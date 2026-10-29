import JSZip from "jszip";
import { candidates } from "./data";

// Real in-browser ingestion: parses uploaded CSV/TSV/XLSX (optionally inside a
// ZIP) and derives every statistic, score and chart from the actual file data.

export interface EvidenceRow {
  id: string;
  gene: string;
  uniprot: string;
  desc: string;
  studyCount: number | null;
  log2fc: number | null;
  fdr: number | null;
  ev: boolean | null;
  score: number | null;
  decision: string;
  sourceFile: string;
}

export interface ParsedDataset {
  source: "demo" | "real";
  fileName: string;
  sizeMB: number;
  fileCount: number;
  files: string[];
  rows: EvidenceRow[];
  significantCount: number;
  scoredCount: number;
  lowestFdr: number | null;
  capabilities: { foldChange: boolean; fdr: boolean; ev: boolean };
  notes: string[];
}

export type ParseProgress = { stage?: string; pct?: number; logs?: string[] };
export type ParseResult = { ok: true; dataset: ParsedDataset } | { ok: false; error: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const DATA_EXTENSIONS = [".csv", ".tsv", ".txt", ".xlsx", ".xls"];

const isDataFile = (name: string) =>
  DATA_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

// ---------- column mapping ----------

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

interface ColumnMap {
  gene: number | null;
  uniprot: number | null;
  log2fc: number | null;
  pval: number | null;
  fdr: number | null;
  ev: number | null;
  desc: number | null;
}

function mapColumns(headers: string[]): ColumnMap {
  const map: ColumnMap = { gene: null, uniprot: null, log2fc: null, pval: null, fdr: null, ev: null, desc: null };
  headers.forEach((raw, idx) => {
    const n = norm(raw);
    if (!n) return;
    // Order matters: more specific patterns first, ambiguous short tokens last.
    if (map.fdr === null && (n.includes("fdr") || n.includes("qvalue") || n.includes("padj") || n.includes("adjustedp") || n.includes("benjamini") || n === "adjp" || n === "adjpval")) map.fdr = idx;
    else if (map.pval === null && (n === "p" || n === "pvalue" || n === "pval" || n === "pvalues")) map.pval = idx;
    else if (map.log2fc === null && (n.includes("log2fc") || n.includes("log2fold") || n === "logfc" || n === "fc" || n.includes("foldchange"))) map.log2fc = idx;
    else if (map.ev === null && (n === "ev" || n.includes("evpresence") || n.includes("evevidence") || n.includes("extracellularvesicle") || n.includes("exosome") || n.includes("vesicle"))) map.ev = idx;
    else if (map.gene === null && (n === "gene" || n === "genes" || n.includes("genesymbol") || n === "genename" || n === "symbol" || n === "geneid")) map.gene = idx;
    else if (map.desc === null && (n.includes("description") || n.includes("proteinname") || n === "function" || n === "product" || n === "protein")) map.desc = idx;
    else if (map.uniprot === null && (n.includes("uniprot") || n === "accession" || n === "proteinid" || n === "entry" || n === "uniprotacc")) map.uniprot = idx;
  });
  return map;
}

function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().replace(/,/g, "").replace(/%$/, "");
  if (!s || s === "-" || s === "NA" || s === "NaN" || s === "null") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseEv(value: unknown): boolean | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().toLowerCase();
  if (!s) return null;
  if (["true", "yes", "y", "1", "present", "validated"].includes(s)) return true;
  if (["false", "no", "n", "0", "absent"].includes(s)) return false;
  return null;
}

function cell(row: unknown[], idx: number | null): unknown {
  if (idx === null) return null;
  return row[idx] ?? null;
}

// ---------- scoring ----------

function computeScore(log2fc: number | null, fdr: number | null, ev: boolean | null): number | null {
  if (log2fc === null || fdr === null) return null;
  let s = 0;
  const a = Math.abs(log2fc);
  s += a >= 2 ? 4 : a >= 1 ? 3 : a >= 0.58 ? 2 : a >= 0.25 ? 1 : 0;
  s += fdr < 1e-6 ? 4 : fdr < 0.01 ? 3 : fdr < 0.05 ? 2 : fdr < 0.5 ? 1 : 0;
  if (ev === true) s += 2;
  return Math.min(10, s);
}

function decisionFor(score: number | null): string {
  if (score === null) return "Insufficient evidence columns";
  if (score >= 8) return "Priority target for validation";
  if (score >= 5) return "Candidate biomarker";
  if (score >= 1) return "Low-evidence observation";
  return "Below significance thresholds";
}

// ---------- delimited text parsing ----------

function sniffDelimiter(line: string): string {
  const counts: Record<string, number> = { "\t": 0, ",": 0, ";": 0 };
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]! += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[1] ? (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ",") : ",";
}

function parseDelimited(text: string): string[][] {
  const clean = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const firstLine = clean.slice(0, clean.indexOf("\n") + 1 || 2048);
  const delim = sniffDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== "")) rows.push(row);
  }
  return rows;
}

// ---------- row assembly ----------

function rowsToEvidence(
  table: string[][],
  sourceFile: string,
  startIndex: number,
): EvidenceRow[] {
  if (table.length < 2) return [];
  const headers = table[0]!.map((h, i) => h.trim() || `Column_${i + 1}`);
  const col = mapColumns(headers);
  const out: EvidenceRow[] = [];

  table.slice(1).forEach((cells, i) => {
    const log2fc = parseNumber(cell(cells, col.log2fc)) ?? parseNumber(cell(cells, col.pval)) === null ? parseNumber(cell(cells, col.log2fc)) : parseNumber(cell(cells, col.log2fc));
    const fdrValue = parseNumber(cell(cells, col.fdr));
    const pValue = parseNumber(cell(cells, col.pval));
    const fdr = fdrValue ?? (pValue !== null ? pValue * table.length : null); // Bonferroni-style fallback from raw p
    const ev = parseEv(cell(cells, col.ev));

    const fallbackTextIdx = col.gene ?? col.desc ?? col.uniprot;
    const gene = (col.gene !== null ? String(cell(cells, col.gene) ?? "").trim() : "") ||
      (col.uniprot !== null ? String(cell(cells, col.uniprot) ?? "").trim() : "");
    const uniprot = col.uniprot !== null ? String(cell(cells, col.uniprot) ?? "").trim() : "";
    const desc = col.desc !== null ? String(cell(cells, col.desc) ?? "").trim() : "";

    if (!gene && !uniprot && !desc && log2fc === null && fdr === null) return;

    const score = computeScore(log2fc, fdr, ev);
    out.push({
      id: `${sourceFile}#${startIndex + i}`,
      gene: gene || `Row_${startIndex + i + 1}`,
      uniprot,
      desc,
      studyCount: null,
      log2fc,
      fdr: fdr !== null && Number.isFinite(fdr) && fdr > 0 ? fdr : null,
      ev,
      score,
      decision: decisionFor(score),
      sourceFile,
    });
  });
  return out;
}

// ---------- XLSX parsing ----------

async function parseXlsx(buffer: ArrayBuffer, sourceFile: string): Promise<EvidenceRow[]> {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  await wb.xlsx.load(buffer);
  const out: EvidenceRow[] = [];
  let offset = 0;
  wb.eachSheet((ws) => {
    const table: string[][] = [];
    ws.eachRow((row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      table.push(values.map((v) => (v === null || v === undefined ? "" : String(v instanceof Date ? v.toISOString() : v))));
    });
    out.push(...rowsToEvidence(table, `${sourceFile} :: ${ws.name}`, offset));
    offset += Math.max(0, table.length - 1);
  });
  return out;
}

// ---------- main entry ----------

export async function parseDataset(
  file: File,
  onProgress: (update: ParseProgress) => void,
): Promise<ParseResult> {
  const fileName = file.name;
  const sizeMB = file.size / (1024 * 1024);
  const notes: string[] = [];
  const files: string[] = [];
  const buffers: { name: string; kind: "text" | "xlsx"; text?: string; buffer?: ArrayBuffer }[] = [];

  try {
    onProgress({ stage: "Stage 1/4: Reading & unpacking archive...", pct: 10 });
    await sleep(200);

    const isZip = fileName.toLowerCase().endsWith(".zip");
    if (isZip) {
      const zip = await new JSZip().loadAsync(file);
      const entries = Object.values(zip.files).filter((e) => !e.dir);
      const dataEntries = entries.filter((e) => isDataFile(e.name));
      files.push(...dataEntries.slice(0, 40).map((e) => e.name));
      notes.push(`${entries.length} files in archive, ${dataEntries.length} data files detected.`);
      if (entries.length - dataEntries.length > 0) {
        notes.push(`${entries.length - dataEntries.length} non-data files skipped.`);
      }

      let processed = 0;
      for (const entry of dataEntries.slice(0, 40)) {
        const lower = entry.name.toLowerCase();
        if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
          buffers.push({ name: entry.name, kind: "xlsx", buffer: await entry.async("arraybuffer") });
        } else {
          buffers.push({ name: entry.name, kind: "text", text: await entry.async("string") });
        }
        processed++;
        onProgress({ pct: Math.min(40, 10 + (processed / Math.max(1, dataEntries.length)) * 30) });
      }
      onProgress({ logs: [`Unpacked ${entries.length} internal files; parsing ${buffers.length} data tables.`] });
    } else {
      files.push(fileName);
      if (fileName.toLowerCase().endsWith(".xlsx") || fileName.toLowerCase().endsWith(".xls")) {
        buffers.push({ name: fileName, kind: "xlsx", buffer: await file.arrayBuffer() });
      } else {
        buffers.push({ name: fileName, kind: "text", text: await file.text() });
      }
      onProgress({ logs: [`Read ${fileName} (${sizeMB.toFixed(2)} MB) into browser memory.`] });
    }

    // Parse every table
    onProgress({ stage: "Stage 2/4: Parsing data tables...", pct: 50 });
    await sleep(150);
    const rows: EvidenceRow[] = [];
    for (const b of buffers) {
      if (b.kind === "xlsx" && b.buffer) rows.push(...(await parseXlsx(b.buffer, b.name)));
      else if (b.kind === "text" && b.text !== undefined) {
        rows.push(...rowsToEvidence(parseDelimited(b.text), b.name, 0));
      }
      onProgress({ pct: Math.min(70, 50 + (rows.length > 0 ? 5 : 0)) });
    }

    if (rows.length === 0) {
      return {
        ok: false,
        error:
          "No protein rows could be extracted. Make sure the file is a CSV/TSV/XLSX table with a header row (gene/protein IDs, optionally log2 fold change, p-value/FDR).",
      };
    }

    onProgress({ stage: "Stage 3/4: Normalizing & mapping columns...", pct: 80 });
    await sleep(150);

    const hasFc = rows.some((r) => r.log2fc !== null);
    const hasFdr = rows.some((r) => r.fdr !== null);
    const hasEv = rows.some((r) => r.ev !== null);
    notes.push(
      `Column mapping: fold change ${hasFc ? "found" : "not found"}, significance ${hasFdr ? "found" : "not found"}, EV evidence ${hasEv ? "found" : "not found"}.`,
    );
    if (!hasFc || !hasFdr) {
      notes.push("Add Log2 fold-change and FDR/p-value columns to unlock volcano plot and rubric scoring.");
    }
    onProgress({ logs: [`Mapped ${rows.length.toLocaleString()} protein rows across ${files.length} dataset(s).`] });

    onProgress({ stage: "Stage 4/4: Scoring & assembling dashboard...", pct: 95 });
    await sleep(150);

    const scored = rows.filter((r) => r.score !== null);
    const significant = rows.filter((r) => r.score !== null && r.score >= 5);
    const fdrValues = rows.map((r) => r.fdr).filter((f): f is number => f !== null);
    const lowestFdr = fdrValues.length ? Math.min(...fdrValues) : null;

    onProgress({ pct: 100, logs: [`Rubric scored ${scored.length.toLocaleString()} targets; ${significant.length.toLocaleString()} candidate biomarkers.`] });

    return {
      ok: true,
      dataset: {
        source: "real",
        fileName,
        sizeMB,
        fileCount: files.length,
        files,
        rows,
        significantCount: significant.length,
        scoredCount: scored.length,
        lowestFdr,
        capabilities: { foldChange: hasFc, fdr: hasFdr, ev: hasEv },
        notes,
      },
    };
  } catch (err) {
    return { ok: false, error: `Failed to parse "${fileName}": ${err instanceof Error ? err.message : String(err)}` };
  }
}

// ---------- built-in demo cohort ----------

export function buildDemoDataset(): ParsedDataset {
  const rows: EvidenceRow[] = candidates.map((c, i) => ({
    id: `demo#${i}`,
    gene: c.gene,
    uniprot: c.uniprot,
    desc: c.desc,
    studyCount: c.count,
    log2fc: c.log2fc,
    fdr: Number(c.fdr),
    ev: c.ev === "True",
    score: c.score,
    decision: c.decision,
    sourceFile: "CRC_Cohort_Proteomics_Master (sample)",
  }));
  return {
    source: "demo",
    fileName: "CRC_Cohort_Proteomics_Master.zip (built-in sample)",
    sizeMB: 148,
    fileCount: 90,
    files: ["90 bundled CPTAC / HPA / Expression Atlas datasets (sample cohort)"],
    rows,
    significantCount: rows.length,
    scoredCount: rows.length,
    lowestFdr: Math.min(...rows.map((r) => r.fdr ?? 1)),
    capabilities: { foldChange: true, fdr: true, ev: true },
    notes: ["Built-in demonstration cohort — replace by uploading your own archive."],
  };
}

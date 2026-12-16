import type { ParsedDataset } from "./ingest";

const formatFdr = (n: number) => (n < 0.001 ? n.toExponential(2) : n.toPrecision(3));

// Assembles the master workbook entirely in the browser, from the parsed dataset.
export async function exportMasterExcel(dataset: ParsedDataset) {
  const [{ Workbook }, { saveAs }] = await Promise.all([
    import("exceljs"),
    import("file-saver"),
  ]);

  const wb = new Workbook();
  wb.creator = "ProteoPipe by Mk tech";
  wb.created = new Date();

  const writeSheet = (
    name: string,
    columns: { header: string; key: string; width: number }[],
    rows: Record<string, string | number | null>[],
  ) => {
    const ws = wb.addWorksheet(name);
    ws.columns = columns;
    rows.forEach((r) => ws.addRow(r));
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFB085" }, name: "Georgia" };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E1017" } };
    return ws;
  };

  // 01 — dataset summary
  writeSheet(
    "01_Summary",
    [
      { header: "Parameter / Metric", key: "k", width: 28 },
      { header: "Value", key: "v", width: 60 },
    ],
    [
      { k: "Pipeline Engine", v: "ProteoPipe by Mk tech" },
      { k: "Source File", v: dataset.fileName },
      { k: "Source Type", v: dataset.source === "demo" ? "Built-in demonstration cohort" : "User-uploaded archive" },
      { k: "Size (MB)", v: dataset.sizeMB.toFixed(2) },
      { k: "Data Tables Parsed", v: dataset.fileCount },
      { k: "Total Evidence Rows", v: dataset.rows.length },
      { k: "Scored Rows", v: dataset.scoredCount },
      { k: "Candidate Biomarkers (score >= 5)", v: dataset.significantCount },
      { k: "Lowest FDR", v: dataset.lowestFdr === null ? "not found" : formatFdr(dataset.lowestFdr) },
      { k: "Fold-Change Column", v: dataset.capabilities.foldChange ? "found" : "not found" },
      { k: "Significance Column", v: dataset.capabilities.fdr ? "found" : "not found" },
      { k: "EV Evidence Column", v: dataset.capabilities.ev ? "found" : "not found" },
      ...dataset.notes.map((n, i) => ({ k: `Note ${i + 1}`, v: n })),
    ],
  );

  // 02 — every extracted evidence row
  writeSheet(
    "02_All_Protein_Evidence",
    [
      { header: "Gene_Symbol", key: "gene", width: 16 },
      { header: "UniProt_ID", key: "uniprot", width: 16 },
      { header: "Description", key: "desc", width: 50 },
      { header: "Log2FC", key: "log2fc", width: 12 },
      { header: "FDR", key: "fdr", width: 14 },
      { header: "EV_Presence", key: "ev", width: 12 },
      { header: "Rubric_Score", key: "score", width: 12 },
      { header: "Decision", key: "decision", width: 45 },
      { header: "Source_File", key: "source", width: 40 },
    ],
    dataset.rows.slice(0, 50_000).map((r) => ({
      gene: r.gene,
      uniprot: r.uniprot || null,
      desc: r.desc || null,
      log2fc: r.log2fc,
      fdr: r.fdr === null ? null : formatFdr(r.fdr),
      ev: r.ev === null ? "not reported" : r.ev ? "Present" : "Absent",
      score: r.score,
      decision: r.decision,
      source: r.sourceFile,
    })),
  );

  // 03 — priority candidates (rubric score >= 5), ranked
  writeSheet(
    "03_Priority_Candidates",
    [
      { header: "Gene_Symbol", key: "gene", width: 16 },
      { header: "UniProt_ID", key: "uniprot", width: 16 },
      { header: "Log2FC", key: "log2fc", width: 12 },
      { header: "FDR", key: "fdr", width: 14 },
      { header: "EV_Presence", key: "ev", width: 12 },
      { header: "Rubric_Score", key: "score", width: 12 },
      { header: "Decision", key: "decision", width: 45 },
    ],
    dataset.rows
      .filter((r) => r.score !== null && r.score >= 5)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.fdr ?? 1) - (b.fdr ?? 1))
      .slice(0, 5_000)
      .map((r) => ({
        gene: r.gene,
        uniprot: r.uniprot || null,
        log2fc: r.log2fc,
        fdr: r.fdr === null ? null : formatFdr(r.fdr),
        ev: r.ev === null ? "not reported" : r.ev ? "Present" : "Absent",
        score: r.score,
        decision: r.decision,
      })),
  );

  // 04 — parsed file inventory
  writeSheet(
    "04_Source_Files",
    [
      { header: "Index", key: "i", width: 8 },
      { header: "File", key: "f", width: 80 },
    ],
    dataset.files.map((f, i) => ({ i: i + 1, f })),
  );

  // 05 — parsing notes / column mapping
  writeSheet(
    "05_Parsing_Notes",
    [
      { header: "Note", key: "n", width: 100 },
    ],
    dataset.notes.map((n) => ({ n })),
  );

  const buffer = await wb.xlsx.writeBuffer();
  const baseName = dataset.fileName.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_").slice(0, 60) || "dataset";
  saveAs(new Blob([buffer]), `ProteoPipe_Master_${baseName}.xlsx`);
}

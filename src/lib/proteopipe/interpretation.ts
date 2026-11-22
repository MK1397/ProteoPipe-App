import { z } from "zod";
import type { EvidenceRow, ParsedDataset } from "./ingest";

export const MAX_AI_EVIDENCE_ROWS = 40;

const evidenceRowSchema = z
  .object({
    evidenceId: z.string().regex(/^E\d{3}$/),
    gene: z.string().trim().min(1).max(100),
    uniprot: z.string().max(40),
    log2fc: z.number().finite().nullable(),
    significanceValue: z.number().finite().nullable(),
    evPresence: z.enum(["present", "absent", "not reported"]),
    score: z.number().min(0).max(10).nullable(),
  })
  .strict();

export const interpretationInputSchema = z
  .object({
    datasetSource: z.literal("real"),
    fileCount: z.number().int().min(1).max(40),
    rowCount: z.number().int().min(1).max(500_000),
    namedProteinRows: z.number().int().min(0).max(500_000),
    foldChangeRows: z.number().int().min(0).max(500_000),
    significanceRows: z.number().int().min(0).max(500_000),
    rowsBelowPoint05: z.number().int().min(0).max(500_000),
    upRowsBelowPoint05: z.number().int().min(0).max(500_000),
    downRowsBelowPoint05: z.number().int().min(0).max(500_000),
    evEvidenceRows: z.number().int().min(0).max(500_000),
    rubricScoredRows: z.number().int().min(0).max(500_000),
    evidenceRows: z.array(evidenceRowSchema).min(1).max(MAX_AI_EVIDENCE_ROWS),
  })
  .strict();

export const interpretationOutputSchema = z
  .object({
    overview: z.string().min(1).max(1200),
    findings: z
      .array(
        z
          .object({
            title: z.string().min(1).max(120),
            interpretation: z.string().min(1).max(700),
            strength: z.enum(["consistent", "suggestive", "limited"]),
            evidenceIds: z.array(z.string().regex(/^E\d{3}$/)).min(1).max(6),
          })
          .strict(),
      )
      .max(5),
    limitations: z.array(z.string().min(1).max(400)).max(6),
  })
  .strict();

export type InterpretationInput = z.infer<typeof interpretationInputSchema>;
export type InterpretationOutput = z.infer<typeof interpretationOutputSchema>;

export type PreparedInterpretation =
  | { ok: true; input: InterpretationInput; evidenceRows: EvidenceRow[] }
  | { ok: false; reason: string };

const isPlaceholderGene = (gene: string) => /^row_\d+$/i.test(gene.trim());

function hasProteinIdentifier(row: EvidenceRow) {
  return (Boolean(row.gene.trim()) && !isPlaceholderGene(row.gene)) || Boolean(row.uniprot.trim());
}

function sortEvidence(a: EvidenceRow, b: EvidenceRow) {
  const aSignificance = a.fdr ?? Number.POSITIVE_INFINITY;
  const bSignificance = b.fdr ?? Number.POSITIVE_INFINITY;
  if (aSignificance !== bSignificance) return aSignificance - bSignificance;
  return Math.abs(b.log2fc ?? 0) - Math.abs(a.log2fc ?? 0);
}

function toAiEvidenceRow(row: EvidenceRow, index: number): InterpretationInput["evidenceRows"][number] {
  return {
    evidenceId: `E${String(index + 1).padStart(3, "0")}`,
    gene: isPlaceholderGene(row.gene) ? row.uniprot : row.gene.trim() || row.uniprot.trim(),
    uniprot: row.uniprot.trim(),
    log2fc: row.log2fc,
    significanceValue: row.fdr,
    evPresence: row.ev === true ? "present" : row.ev === false ? "absent" : "not reported",
    score: row.score,
  };
}

export function prepareInterpretationInput(dataset: ParsedDataset): PreparedInterpretation {
  if (dataset.source !== "real") {
    return { ok: false, reason: "Upload a real dataset before requesting AI findings." };
  }

  const namedRows = dataset.rows.filter(hasProteinIdentifier);
  if (namedRows.length === 0) {
    return {
      ok: false,
      reason: "No named protein identifiers were found in the extracted rows.",
    };
  }

  const evidenceRows = [...namedRows].sort(sortEvidence).slice(0, MAX_AI_EVIDENCE_ROWS);
  const statisticallyMarked = namedRows.filter((row) => row.fdr !== null);
  const belowPoint05 = statisticallyMarked.filter((row) => (row.fdr ?? 1) < 0.05);

  const input = interpretationInputSchema.parse({
    datasetSource: "real",
    fileCount: Math.max(1, Math.min(dataset.fileCount, 40)),
    rowCount: dataset.rows.length,
    namedProteinRows: namedRows.length,
    foldChangeRows: dataset.rows.filter((row) => row.log2fc !== null).length,
    significanceRows: statisticallyMarked.length,
    rowsBelowPoint05: belowPoint05.length,
    upRowsBelowPoint05: belowPoint05.filter((row) => (row.log2fc ?? 0) > 0).length,
    downRowsBelowPoint05: belowPoint05.filter((row) => (row.log2fc ?? 0) < 0).length,
    evEvidenceRows: dataset.rows.filter((row) => row.ev !== null).length,
    rubricScoredRows: dataset.rows.filter((row) => row.score !== null).length,
    evidenceRows: evidenceRows.map(toAiEvidenceRow),
  });

  return { ok: true, input, evidenceRows };
}
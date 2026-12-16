import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { interpretationInputSchema, interpretationOutputSchema } from "@/lib/proteopipe/interpretation";

const responsePayloadSchema = z.object({ output_text: z.string() });

const resultSchema = z.object({
  ok: z.literal(true),
  interpretation: interpretationOutputSchema,
  model: z.string(),
});

const failureSchema = z.object({ ok: z.literal(false), reason: z.string() });

export const interpretationResultSchema = z.union([resultSchema, failureSchema]);

export type InterpretationResult = z.infer<typeof interpretationResultSchema>;

const SYSTEM_PROMPT = [
  "You are a careful proteomics data analyst. You receive a compact, bounded summary of protein-level",
  "evidence rows extracted from ONE user-upposted dataset (gene/protein identifiers, log2 fold change,",
  "significance values, extracellular-vesicle evidence, and a 0-10 rubric score).",
  "Interpret ONLY these supplied numbers. Cite specific evidence IDs (E001, E002, ...) for every finding.",
  "Never invent mechanisms, external studies, causal claims, or clinical recommendations.",
  "Never treat the data as patient-specific or diagnostic. Flag missing columns and low coverage as",
  "limitations. If the evidence is weak, say so plainly.",
].join(" ");

export const interpretBiomarkers = createServerFn({ method: "POST" })
  .validator(interpretationInputSchema)
  .handler(async ({ data }): Promise<InterpretationResult> => {
    const lines = data.evidenceRows.map((row) => {
      const parts = [
        row.evidenceId,
        row.gene,
        row.uniprot || "uniprot-unreported",
        `log2fc=${row.log2fc === null ? "n/a" : row.log2fc.toFixed(3)}`,
        `significance=${row.significanceValue === null ? "n/a" : row.significanceValue.toExponential(2)}`,
        `ev=${row.evPresence}`,
        `score=${row.score === null ? "n/a" : row.score}`,
      ];
      return parts.join(" | ");
    });

    const coverage = [
      `Dataset: ${data.rowCount.toLocaleString()} measured protein rows across ${data.fileCount} table(s).`,
      `Rows with named protein identifiers: ${data.namedProteinRows.toLocaleString()}.`,
      `Rows with fold-change values: ${data.foldChangeRows.toLocaleString()}; with significance values: ${data.significanceRows.toLocaleString()}.`,
      `Rows below FDR/p 0.05: ${data.rowsBelowPoint05.toLocaleString()} (up ${data.upRowsBelowPoint05.toLocaleString()}, down ${data.downRowsBelowPoint05.toLocaleString()}).`,
      `Rows with extracellular-vesicle evidence: ${data.evEvidenceRows.toLocaleString()}; rubric-scored rows: ${data.rubricScoredRows.toLocaleString()}.`,
      `The ${data.evidenceRows.length} evidence rows below are the strongest-supported examples, sorted by significance then fold change.`,
    ].join("\n");

    const userPrompt = [coverage, "", "Evidence rows:", ...lines].join("\n");

    try {
      const response = await generateResponse({
        model: "openai/gpt-5.4-mini",
        input: [
          {
            role: "developer",
            content: [{ type: "input_text", text: SYSTEM_PROMPT }],
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: [
                  userPrompt,
                  "",
                  "Return JSON only, matching this shape:",
                  '{"overview": string, "findings": [{"title": string, "interpretation": string, "strength": "consistent"|"suggestive"|"limited", "evidenceIds": string[]}], "limitations": string[]}',
                  "At most 5 findings and 6 limitations. Each evidenceId must be one of the supplied IDs.",
                  "Return JSON.",
                ].join("\n"),
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "biomarker_interpretation",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["overview", "findings", "limitations"],
              properties: {
                overview: { type: "string" },
                findings: {
                  type: "array",
                  maxItems: 5,
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["title", "interpretation", "strength", "evidenceIds"],
                    properties: {
                      title: { type: "string" },
                      interpretation: { type: "string" },
                      strength: { type: "string", enum: ["consistent", "suggestive", "limited"] },
                      evidenceIds: {
                        type: "array",
                        minItems: 1,
                        maxItems: 6,
                        items: { type: "string", pattern: "^E\\d{3}$" },
                      },
                    },
                  },
                },
                limitations: {
                  type: "array",
                  maxItems: 6,
                  items: { type: "string" },
                },
              },
            } as const,
          },
        },
      });

      const raw = responsePayloadSchema.parse(await response.json()).output_text;
      const parsed = interpretationOutputSchema.parse(JSON.parse(raw));

      // The model may cite rows it was never given — strip any fabricated IDs.
      const allowed = new Set(data.evidenceRows.map((r) => r.evidenceId));
      const findings = parsed.findings
        .map((f) => ({ ...f, evidenceIds: f.evidenceIds.filter((id) => allowed.has(id)) }))
        .filter((f) => f.evidenceIds.length > 0);

      return {
        ok: true as const,
        interpretation: { ...parsed, findings },
        model: "openai/gpt-5.4-mini",
      };
    } catch (err) {
      if (err instanceof GatewayError) {
        return {
          ok: false as const,
          reason: `The AI analysis service rejected the request (${err.code ?? "unknown error"}). Try again in a moment.`,
        };
      }
      if (err instanceof z.ZodError) {
        return {
          ok: false as const,
          reason: "The AI response did not match the expected evidence format and was discarded.",
        };
      }
      console.error(err);
      return { ok: false as const, reason: "The AI analysis service could not be reached. Try again shortly." };
    }
  });

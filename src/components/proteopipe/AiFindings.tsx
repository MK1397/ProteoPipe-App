import { useMemo, useState } from "react";
import type { InterpretationInput, InterpretationOutput } from "@/lib/proteopipe/interpretation";
import type { EvidenceRow } from "@/lib/proteopipe/ingest";

interface AiFindingsProps {
  datasetName: string;
  prepared: { input: InterpretationInput; evidenceRows: EvidenceRow[] } | { reason: string };
  isDemo: boolean;
}

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; reason: string }
  | { kind: "done"; result: InterpretationOutput; model: string };

const STRENGTH_STYLES: Record<InterpretationOutput["findings"][number]["strength"], string> = {
  consistent: "border-success/60 bg-success/10 text-success",
  suggestive: "border-primary/40 bg-primary/10 text-primary",
  limited: "border-muted-foreground/40 bg-muted text-muted-foreground",
};

const fmt = (n: number) => n.toLocaleString();

export function AiFindings({ datasetName, prepared, isDemo }: AiFindingsProps) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const evidenceById = useMemo(() => {
    if (!prepared || "reason" in prepared) return new Map<string, EvidenceRow>();
    return new Map(prepared.evidenceRows.map((r, i) => [`E${String(i + 1).padStart(3, "0")}`, r]));
  }, [prepared]);

  const run = async () => {
    if (!prepared || "reason" in prepared) return;
    setState({ kind: "loading" });
    try {
      const { interpretBiomarkers } = await import("@/lib/proteopipe/interpret-biomarkers");
      const result = await interpretBiomarkers({ data: prepared.input });
      if (result.ok) setState({ kind: "done", result: result.interpretation, model: result.model });
      else setState({ kind: "error", reason: result.reason });
    } catch {
      setState({ kind: "error", reason: "The AI analysis request failed. Check your connection and try again." });
    }
  };

  if (isDemo) {
    return (
      <div className="glass-card space-y-3 rounded-3xl p-6">
        <h3 className="font-title text-lg font-bold text-white">AI Biomarker Interpretation</h3>
        <p className="text-xs text-muted-foreground">
          The built-in sample cohort is demonstration data, so it is never sent for AI interpretation. Upload your own
          proteomics archive, then return to this tab for an evidence-grounded analysis of your dataset.
        </p>
      </div>
    );
  }

  if (prepared === null || "reason" in prepared) {
    return (
      <div className="glass-card space-y-3 rounded-3xl p-6">
        <h3 className="font-title text-lg font-bold text-white">AI Biomarker Interpretation</h3>
        <p className="text-xs text-muted-foreground">
          {prepared && "reason" in prepared
            ? prepared.reason
            : "This dataset cannot be interpreted yet."}
        </p>
      </div>
    );
  }

  const { input } = prepared;
  const coverage = [
    { label: "Protein rows measured", value: fmt(input.rowCount) },
    { label: "Named proteins", value: fmt(input.namedProteinRows) },
    { label: "With fold change", value: fmt(input.foldChangeRows) },
    { label: "With significance value", value: fmt(input.significanceRows) },
    { label: "Significant at 0.05 (up / down)", value: `${fmt(input.upRowsBelowPoint05)} / ${fmt(input.downRowsBelowPoint05)}` },
    { label: "With EV evidence", value: fmt(input.evEvidenceRows) },
    { label: "Rubric scored", value: fmt(input.rubricScoredRows) },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-card space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-title text-lg font-bold text-white">AI Biomarker Interpretation</h3>
            <p className="text-xs text-muted-foreground">
              Evidence-grounded readout of <span className="text-white">{datasetName}</span> — every finding cites the
              evidence IDs it is based on.
            </p>
          </div>
          {state.kind !== "loading" && (
            <button
              type="button"
              onClick={() => void run()}
              className="rounded-xl bg-gradient-to-r from-[oklch(0.72_0.14_43)] via-[oklch(0.77_0.11_48)] to-primary px-6 py-2.5 text-xs font-bold text-primary-foreground shadow-xl shadow-primary/20 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              {state.kind === "done" ? "Re-run AI Analysis" : "Run AI Analysis"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          {coverage.map((c) => (
            <div key={c.label} className="rounded-xl border border-primary/15 bg-secondary/60 p-3">
              <p className="font-title text-lg font-bold text-white">{c.value}</p>
              <p className="font-mono-code text-[10px] leading-tight text-muted-foreground">{c.label}</p>
            </div>
          ))}
        </div>

        <p className="font-mono-code text-[11px] text-muted-foreground">
          The {input.evidenceRows.length} strongest rows are sent for interpretation — never your raw archive or
          sample-level values.
        </p>

        {state.kind === "loading" && (
          <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 font-mono-code text-xs text-primary">
            <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
            Analyzing {fmt(input.rowCount)} protein rows for evidence-backed findings...
          </div>
        )}

        {state.kind === "error" && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4">
            <p className="text-xs text-destructive">{state.reason}</p>
            <button
              type="button"
              onClick={() => void run()}
              className="mt-2 font-mono-code text-[11px] text-primary underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}

        {state.kind === "done" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-secondary/50 p-4">
              <p className="font-mono-code text-[10px] uppercase tracking-wide text-primary">Cohort overview</p>
              <p className="mt-1 text-sm leading-relaxed text-white">{state.result.overview}</p>
            </div>

            {state.result.findings.map((f) => (
              <div key={f.title} className="rounded-xl border border-primary/15 bg-[oklch(0.13_0.008_285)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-title text-sm font-bold text-white">{f.title}</h4>
                  <span
                    className={`rounded-full border px-2.5 py-1 font-mono-code text-[10px] ${STRENGTH_STYLES[f.strength]}`}
                  >
                    {f.strength}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-accent">{f.interpretation}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {f.evidenceIds.map((id) => {
                    const row = evidenceById.get(id);
                    return (
                      <span
                        key={id}
                        title={row ? `${row.gene} — ${row.decision}` : id}
                        className="rounded bg-primary/10 px-2 py-0.5 font-mono-code text-[10px] text-primary"
                      >
                        {id}: {row ? row.gene : "unknown"}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}

            {state.result.limitations.length > 0 && (
              <div className="rounded-xl border border-muted-foreground/25 bg-muted/40 p-4">
                <p className="font-mono-code text-[10px] uppercase tracking-wide text-muted-foreground">
                  Dataset limitations
                </p>
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-muted-foreground">
                  {state.result.limitations.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="font-mono-code text-[10px] text-muted-foreground">
              Generated by {state.model}. Statistical values come from your file; the narrative is model-generated and
              must be verified before any research or clinical use.
            </p>
          </div>
        )}

        {state.kind === "idle" && (
          <p className="text-xs text-muted-foreground">
            Run the analysis to get an overview of cohort coverage, key evidence-backed findings with confidence
            levels, and dataset limitations.
          </p>
        )}
      </div>
    </div>
  );
}

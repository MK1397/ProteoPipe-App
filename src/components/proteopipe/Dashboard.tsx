import { useState } from "react";
import { VolcanoChart } from "./VolcanoChart";
import { RankingChart } from "./RankingChart";
import { EvidenceMatrix } from "./EvidenceMatrix";
import { ProteinStudio } from "./ProteinStudio";
import { exportMasterExcel } from "@/lib/proteopipe/excel";
import type { ParsedDataset } from "@/lib/proteopipe/ingest";

type TabKey = "analytics" | "structure" | "matrix";

const TABS: { key: TabKey; label: string }[] = [
  { key: "analytics", label: "Visual Analytics & Volcano" },
  { key: "structure", label: "3D Protein Molecular Studio" },
  { key: "matrix", label: "Scoring Evidence Matrix" },
];

const formatFdr = (n: number) => (n < 0.001 ? n.toExponential(2) : n.toPrecision(3));

interface DashboardProps {
  dataset: ParsedDataset;
}

export function Dashboard({ dataset }: DashboardProps) {
  const [tab, setTab] = useState<TabKey>("analytics");
  const isDemo = dataset.source === "demo";

  const stats = [
    {
      label: "TOTAL EVIDENCE ROWS",
      value: dataset.rows.length.toLocaleString(),
      sub: `Across ${dataset.fileCount} dataset${dataset.fileCount === 1 ? "" : "s"}`,
      valueClass: "text-white",
      subClass: "text-success",
      accent: "border-l-primary",
    },
    {
      label: "CANDIDATE BIOMARKERS",
      value: dataset.significantCount.toLocaleString(),
      sub: isDemo ? "Upregulated in CRC" : "Rubric score ≥ 5",
      valueClass: "text-primary",
      subClass: "text-accent",
      accent: "border-l-[oklch(0.72_0.14_43)]",
    },
    {
      label: "LOWEST STATISTICAL FDR",
      value: dataset.lowestFdr !== null ? formatFdr(dataset.lowestFdr) : "—",
      sub: dataset.lowestFdr !== null ? "Best-supported signal" : "No significance column found",
      valueClass: "text-white",
      subClass: "text-primary",
      accent: "border-l-primary",
    },
    {
      label: isDemo ? "SAMPLE COHORT" : "DATA TABLES PARSED",
      value: dataset.fileCount.toLocaleString(),
      sub: isDemo ? "Built-in demonstration data" : "From your uploaded archive",
      valueClass: "text-white",
      subClass: "text-success",
      accent: "border-l-success",
    },
  ];

  return (
    <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col space-y-6 p-6">
      {/* Data source banner */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3">
        <div className="font-mono-code text-xs">
          <span className={isDemo ? "text-primary" : "text-success"}>●</span>{" "}
          <span className="text-white">{dataset.fileName}</span>{" "}
          <span className="text-muted-foreground">({dataset.sizeMB.toFixed(1)} MB)</span>
        </div>
        <div className="font-mono-code text-[11px] text-muted-foreground">
          {isDemo
            ? "DEMONSTRATION DATA — upload your own archive for real analysis"
            : `Computed live from your file • ${dataset.rows.length.toLocaleString()} rows`}
        </div>
      </div>

      {/* Top stat cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`glass-card rounded-2xl border-l-4 p-5 ${s.accent}`}>
            <p className="font-mono-code text-xs text-muted-foreground">{s.label}</p>
            <p className={`font-title mt-1 text-3xl font-bold ${s.valueClass}`}>{s.value}</p>
            <span className={`font-mono-code text-[11px] ${s.subClass}`}>{s.sub}</span>
          </div>
        ))}
      </div>

      {/* Tab nav + master export */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-primary/20 pb-4">
        <div className="flex items-center space-x-2 rounded-xl border border-primary/20 bg-card p-1.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={
                tab === t.key
                  ? "rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-md shadow-primary/30 transition"
                  : "rounded-lg px-5 py-2 text-xs font-semibold text-accent transition hover:bg-secondary hover:text-white"
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void exportMasterExcel(dataset)}
          className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[oklch(0.72_0.14_43)] via-[oklch(0.77_0.11_48)] to-primary px-6 py-2.5 text-xs font-bold text-primary-foreground shadow-xl shadow-primary/20 transition hover:scale-[1.02] active:scale-[0.98]"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          <span>Download Master Excel (.xlsx) [5 Sheets]</span>
        </button>
      </div>

      {/* Tab panels */}
      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card space-y-4 rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-title text-lg font-bold text-white">Biomarker Volcano Plot</h3>
                <p className="text-xs text-muted-foreground">Log2 Fold Change vs -Log10 FDR (Click point to inspect)</p>
              </div>
              <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 font-mono-code text-[11px] text-primary">
                FDR &lt; 0.01
              </span>
            </div>
            <VolcanoChart rows={dataset.rows} hasFoldChange={dataset.capabilities.foldChange} hasFdr={dataset.capabilities.fdr} />
          </div>

          <div className="glass-card space-y-4 rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-title text-lg font-bold text-white">Biomarker Priority Scoring</h3>
                <p className="text-xs text-muted-foreground">Ranked by evidence subtotal (max 10)</p>
              </div>
              <span className="rounded-full border border-success/60 bg-success/10 px-2.5 py-1 font-mono-code text-[11px] text-success">
                Top 10 Targets
              </span>
            </div>
            <RankingChart rows={dataset.rows} />
          </div>
        </div>
      )}

      {tab === "structure" && <ProteinStudio />}

      {tab === "matrix" && <EvidenceMatrix rows={dataset.rows} notes={dataset.notes} />}

      <p className="pb-4 text-center font-mono-code text-[11px] text-muted-foreground">
        ProteoPipe v2.4 Pro • {dataset.rows.length.toLocaleString()} evidence rows analyzed • BioGraph AI Engine: SYNCHRONIZED
      </p>
    </main>
  );
}

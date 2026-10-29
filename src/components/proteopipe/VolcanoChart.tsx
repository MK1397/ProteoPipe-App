import { useEffect, useMemo, useRef } from "react";
import {
  Chart,
  ScatterController,
  LineElement,
  PointElement,
  LinearScale,
  Title,
  Tooltip,
  Legend,
  type ChartConfiguration,
} from "chart.js";
import type { EvidenceRow } from "@/lib/proteopipe/ingest";

Chart.register(ScatterController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend);

interface VolcanoChartProps {
  rows: EvidenceRow[];
  hasFoldChange: boolean;
  hasFdr: boolean;
}

export function VolcanoChart({ rows, hasFoldChange, hasFdr }: VolcanoChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<"scatter"> | null>(null);

  const usable = useMemo(
    () => rows.filter((r) => r.log2fc !== null && r.fdr !== null),
    [rows],
  );

  const { sigPoints, bgPoints } = useMemo(() => {
    const sorted = [...usable].sort((a, b) => (a.fdr ?? 1) - (b.fdr ?? 1));
    const sig = sorted
      .filter((r) => (r.fdr ?? 1) < 0.01)
      .slice(0, 300)
      .map((r) => ({ x: r.log2fc as number, y: -Math.log10(r.fdr as number), gene: r.gene }));
    const sigIds = new Set(sig.map((p) => p.gene));
    const bg = usable
      .filter((r) => (r.fdr ?? 1) >= 0.01 && !sigIds.has(r.gene))
      .slice(0, 400)
      .map((r) => ({ x: r.log2fc as number, y: -Math.log10(r.fdr as number), gene: r.gene }));
    return { sigPoints: sig, bgPoints: bg };
  }, [usable]);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node || !hasFoldChange || !hasFdr) return;

    const config: ChartConfiguration<"scatter"> = {
      type: "scatter",
      data: {
        datasets: [
          {
            label: "Significant (FDR < 0.01)",
            data: sigPoints,
            backgroundColor: "#FFB085",
            borderColor: "#FF7B54",
            pointRadius: 6,
            pointHoverRadius: 9,
          },
          {
            label: "Not significant",
            data: bgPoints,
            backgroundColor: "rgba(255, 255, 255, 0.15)",
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: "#D8B4A6", font: { family: "Plus Jakarta Sans", size: 11 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const raw = ctx.raw as { gene: string; x: number; y: number };
                return `${raw.gene}: Log2FC = ${raw.x.toFixed(2)}, -Log10 FDR = ${raw.y.toFixed(2)}`;
              },
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: "Log2 Fold Change", color: "#D8B4A6" },
            grid: { color: "rgba(255, 176, 133, 0.08)" },
            ticks: { color: "#9B9EAB" },
          },
          y: {
            title: { display: true, text: "-Log10 FDR Significance", color: "#D8B4A6" },
            grid: { color: "rgba(255, 176, 133, 0.08)" },
            ticks: { color: "#9B9EAB" },
          },
        },
      },
    };

    const chart = new Chart(node, config);
    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, [sigPoints, bgPoints, hasFoldChange, hasFdr]);

  if (!hasFoldChange || !hasFdr) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-primary/15 bg-muted/40 p-6 text-center font-mono-code text-xs text-muted-foreground">
        Volcano plot needs numeric Log2 fold-change and FDR (or p-value) columns.
        <br />
        Your file did not contain both — the evidence matrix below still holds every row.
      </div>
    );
  }

  return (
    <div className="relative h-80">
      <canvas ref={canvasRef} />
    </div>
  );
}

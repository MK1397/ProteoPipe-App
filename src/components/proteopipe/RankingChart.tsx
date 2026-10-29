import { useEffect, useMemo, useRef } from "react";
import {
  Chart,
  BarController,
  BarElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  type ChartConfiguration,
} from "chart.js";
import type { EvidenceRow } from "@/lib/proteopipe/ingest";

Chart.register(BarController, BarElement, LinearScale, CategoryScale, Tooltip);

export function RankingChart({ rows }: { rows: EvidenceRow[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const top10 = useMemo(
    () =>
      rows
        .filter((r) => r.score !== null)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.fdr ?? 1) - (b.fdr ?? 1))
        .slice(0, 10),
    [rows],
  );

  useEffect(() => {
    const node = canvasRef.current;
    if (!node || top10.length === 0) return;

    const config: ChartConfiguration<"bar"> = {
      type: "bar",
      data: {
        labels: top10.map((r) => r.gene || r.uniprot || "Unnamed"),
        datasets: [
          {
            label: "Evidence Subtotal",
            data: top10.map((r) => r.score as number),
            backgroundColor: top10.map((_, i) =>
              i === 0 ? "#FFB085" : "rgba(255, 176, 133, 0.75)",
            ),
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: "y",
        plugins: { legend: { display: false } },
        scales: {
          x: {
            max: 10,
            title: { display: true, text: "Partial Rubric Score (Max 10)", color: "#D8B4A6" },
            grid: { color: "rgba(255, 176, 133, 0.08)" },
            ticks: { color: "#9B9EAB" },
          },
          y: {
            grid: { display: false },
            ticks: { color: "#F3F3F5", font: { weight: "bold" } },
          },
        },
      },
    };

    const chart = new Chart(node, config);
    return () => chart.destroy();
  }, [top10]);

  if (top10.length === 0) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-primary/15 bg-muted/40 p-6 text-center font-mono-code text-xs text-muted-foreground">
        Rubric scoring needs Log2 fold-change and FDR (or p-value) columns — none detected in your data.
      </div>
    );
  }

  return (
    <div className="relative h-80">
      <canvas ref={canvasRef} />
    </div>
  );
}

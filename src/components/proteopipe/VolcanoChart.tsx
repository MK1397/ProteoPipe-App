import { useMemo } from "react";
import {
  Chart,
  ScatterController,
  LineElement,
  PointElement,
  LinearScale,
  Title,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
} from "chart.js";
import { candidates } from "@/lib/proteopipe/data";

Chart.register(ScatterController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend, Filler);

export function VolcanoChart() {
  const sigPoints = useMemo(
    () =>
      candidates.map((c) => ({
        x: c.log2fc,
        y: -Math.log10(parseFloat(c.fdr)),
        gene: c.gene,
      })),
    [],
  );

  const bgPoints = useMemo(
    () =>
      Array.from({ length: 180 }, (_, i) => ({
        x: (Math.random() - 0.25) * 8,
        y: Math.random() * 10,
        gene: `PROTEIN_${i}`,
      })),
    [],
  );

  return (
    <VolcanoCanvas sigPoints={sigPoints} bgPoints={bgPoints} />
  );
}

function VolcanoCanvas({
  sigPoints,
  bgPoints,
}: {
  sigPoints: { x: number; y: number; gene: string }[];
  bgPoints: { x: number; y: number; gene: string }[];
}) {
  return (
    <canvas
      ref={(node) => {
        if (!node) return;
        const chart = new Chart(node, {
          type: "scatter",
          data: {
            datasets: [
              {
                label: "Significant Biomarkers",
                data: sigPoints,
                backgroundColor: "#FFB085",
                borderColor: "#FF7B54",
                pointRadius: 6,
                pointHoverRadius: 9,
              },
              {
                label: "Non-significant",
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
                  label: (ctx) =>
                    `${(ctx.raw as { gene: string }).gene}: Log2FC = ${(ctx.raw as { x: number }).x.toFixed(2)}, -Log10 FDR = ${(ctx.raw as { y: number }).y.toFixed(2)}`,
                },
              },
            } satisfies ChartOptions["plugins"],
            scales: {
              x: {
                title: { display: true, text: "Log2 Fold Change (Tumor vs Normal)", color: "#D8B4A6" },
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
        });
        // Store cleanup on the canvas node via a closure handed back to React.
        const originalReturn = () => chart.destroy();
        (node as unknown as { __chartCleanup?: () => void }).__chartCleanup = originalReturn;
      }}
      onUnmount={(node) => {
        (node as unknown as { __chartCleanup?: () => void })?.__chartCleanup?.();
      }}
    />
  );
}

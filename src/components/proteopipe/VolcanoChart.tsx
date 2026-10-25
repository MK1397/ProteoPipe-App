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
import { candidates } from "@/lib/proteopipe/data";

Chart.register(ScatterController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend);

export function VolcanoChart() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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

  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;

    const config: ChartConfiguration<"scatter"> = {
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
              label: (ctx) => {
                const raw = ctx.raw as { gene: string; x: number; y: number };
                return `${raw.gene}: Log2FC = ${raw.x.toFixed(2)}, -Log10 FDR = ${raw.y.toFixed(2)}`;
              },
            },
          },
        },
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
    };

    const chart = new Chart(node, config);
    return () => chart.destroy();
  }, [sigPoints, bgPoints]);

  return (
    <div className="relative h-80">
      <canvas ref={canvasRef} />
    </div>
  );
}

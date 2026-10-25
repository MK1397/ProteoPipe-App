import { useEffect, useRef } from "react";
import {
  Chart,
  BarController,
  BarElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  type ChartConfiguration,
} from "chart.js";
import { candidates } from "@/lib/proteopipe/data";

Chart.register(BarController, BarElement, LinearScale, CategoryScale, Tooltip);

export function RankingChart() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = canvasRef.current;
    if (!node) return;

    const config: ChartConfiguration<"bar"> = {
      type: "bar",
      data: {
        labels: candidates.map((c) => c.gene),
        datasets: [
          {
            label: "Evidence Subtotal",
            data: candidates.map((c) => c.score),
            backgroundColor: candidates.map((_, i) =>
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
  }, []);

  return (
    <div className="relative h-80">
      <canvas ref={canvasRef} />
    </div>
  );
}

import { useMemo, useState } from "react";
import { candidates } from "@/lib/proteopipe/data";

export function EvidenceMatrix() {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return candidates.filter(
      (c) =>
        c.gene.toLowerCase().includes(q) ||
        c.uniprot.toLowerCase().includes(q) ||
        c.score.toString().includes(q),
    );
  }, [query]);

  return (
    <div className="glass-card space-y-4 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-title text-lg font-bold text-white">Sheet 05: Scoring Partial Evidence Matrix</h3>
          <p className="text-xs text-muted-foreground">
            Extracted candidate targets filtered by differential abundance and extracellular vesicle evidence
          </p>
        </div>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search gene, uniprot, score..."
          className="w-64 rounded-xl border border-input bg-secondary px-4 py-2 text-xs text-white outline-none transition focus:border-primary"
        />
      </div>

      <div className="custom-scrollbar max-h-[500px] overflow-x-auto rounded-2xl border border-primary/15">
        <table className="w-full text-left text-xs text-foreground">
          <thead className="sticky top-0 border-b border-primary/20 bg-secondary font-mono-code text-primary">
            <tr>
              <th className="p-4">Gene Symbol</th>
              <th className="p-4">UniProt ID</th>
              <th className="p-4">Study Count</th>
              <th className="p-4">Median Log2FC</th>
              <th className="p-4">Lowest FDR</th>
              <th className="p-4">EV Presence</th>
              <th className="p-4">Rubric Score</th>
              <th className="p-4">Clinical Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-primary/8 bg-[oklch(0.13_0.008_285)]">
            {filtered.map((item) => (
              <tr key={item.uniprot} className="transition hover:bg-secondary/60">
                <td className="p-4 font-bold text-primary">{item.gene}</td>
                <td className="p-4 font-mono-code text-white">{item.uniprot}</td>
                <td className="p-4">{item.count} studies</td>
                <td className="p-4 font-semibold text-white">+{item.log2fc.toFixed(2)}</td>
                <td className="p-4 font-mono-code text-muted-foreground">{item.fdr}</td>
                <td className="p-4">
                  <span className="rounded-full border border-success/60 bg-success/10 px-2.5 py-1 font-mono-code text-[10px] text-success">
                    {item.ev}
                  </span>
                </td>
                <td className="p-4 text-sm font-bold text-white">
                  <span className="text-primary">{item.score}</span> / 10
                </td>
                <td className="max-w-xs truncate p-4 text-accent italic">{item.decision}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center font-mono-code text-muted-foreground">
                  No targets match "{query}"
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

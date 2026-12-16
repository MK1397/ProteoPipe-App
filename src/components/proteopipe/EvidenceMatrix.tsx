import { useMemo, useState } from "react";
import type { EvidenceRow } from "@/lib/proteopipe/ingest";

const formatFdr = (n: number) => (n < 0.001 ? n.toExponential(2) : n.toPrecision(3));

interface EvidenceMatrixProps {
  rows: EvidenceRow[];
}

export function EvidenceMatrix({ rows }: EvidenceMatrixProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.gene.toLowerCase().includes(q) ||
        r.uniprot.toLowerCase().includes(q) ||
        r.decision.toLowerCase().includes(q) ||
        r.sourceFile.toLowerCase().includes(q) ||
        (r.score !== null && r.score.toString().includes(q)),
    );
  }, [rows, query]);

  return (
    <div className="glass-card space-y-4 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-title text-lg font-bold text-white">Scoring Evidence Matrix</h3>
          <p className="text-xs text-muted-foreground">
            {rows.length.toLocaleString()} extracted rows — filtered by gene, UniProt, score or source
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
              <th className="p-4">Median Log2FC</th>
              <th className="p-4">Lowest FDR</th>
              <th className="p-4">EV Presence</th>
              <th className="p-4">Rubric Score</th>
              <th className="p-4">Clinical Decision</th>
              <th className="p-4">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-primary/8 bg-[oklch(0.13_0.008_285)]">
            {filtered.slice(0, 500).map((item) => (
              <tr key={item.id} className="transition hover:bg-secondary/60">
                <td className="p-4 font-bold text-primary">{item.gene}</td>
                <td className="p-4 font-mono-code text-white">{item.uniprot || "—"}</td>
                <td className="p-4 font-semibold text-white">
                  {item.log2fc === null ? "—" : `${item.log2fc >= 0 ? "+" : ""}${item.log2fc.toFixed(2)}`}
                </td>
                <td className="p-4 font-mono-code text-muted-foreground">
                  {item.fdr === null ? "—" : formatFdr(item.fdr)}
                </td>
                <td className="p-4">
                  {item.ev === null ? (
                    <span className="font-mono-code text-[10px] text-muted-foreground">not reported</span>
                  ) : (
                    <span
                      className={`rounded-full border px-2.5 py-1 font-mono-code text-[10px] ${
                        item.ev
                          ? "border-success/60 bg-success/10 text-success"
                          : "border-muted-foreground/40 bg-muted text-muted-foreground"
                      }`}
                    >
                      {item.ev ? "Present" : "Absent"}
                    </span>
                  )}
                </td>
                <td className="p-4 text-sm font-bold text-white">
                  {item.score === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <>
                      <span className="text-primary">{item.score}</span> / 10
                    </>
                  )}
                </td>
                <td className="max-w-xs truncate p-4 text-accent italic">{item.decision}</td>
                <td className="max-w-[10rem] truncate p-4 font-mono-code text-[10px] text-muted-foreground">
                  {item.sourceFile}
                </td>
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

      {filtered.length > 500 && (
        <p className="font-mono-code text-[11px] text-muted-foreground">
          Showing first 500 of {filtered.length.toLocaleString()} matching rows — refine the search to narrow down.
        </p>
      )}
    </div>
  );
}

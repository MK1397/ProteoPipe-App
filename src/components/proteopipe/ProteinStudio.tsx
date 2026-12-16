import { useEffect, useMemo, useRef, useState } from "react";
import { candidates, findCandidate, fallbackPdbData, alphaFoldPdbUrl } from "@/lib/proteopipe/data";
import type { EvidenceRow } from "@/lib/proteopipe/ingest";

// 3Dmol.js is loaded at runtime from CDN (browser-only, WebGL).
declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    $3Dmol?: any;
  }
}

const THREEDMOL_CDN = "https://cdnjs.cloudflare.com/ajax/libs/3Dmol/2.0.4/3Dmol-min.js";

function loadThreeDMol(): Promise<void> {
  if (window.$3Dmol) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = THREEDMOL_CDN;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load 3Dmol.js"));
    document.head.appendChild(script);
  });
}

const STYLE_OPTIONS = [
  { value: "cartoon", label: "Ribbon / Cartoon" },
  { value: "surface", label: "Molecular Surface" },
  { value: "sphere", label: "Space-Fill Spheres" },
  { value: "stick", label: "Glowing Sticks" },
];

export interface StudioProtein {
  gene: string;
  uniprot: string;
  desc: string;
  log2fc: number | null;
  fdr: number | null;
  ev: boolean | null;
  score: number | null;
}

interface ProteinStudioProps {
  proteins: StudioProtein[];
}

const formatFdr = (n: number) => (n < 0.001 ? n.toExponential(2) : n.toPrecision(3));

// Any structure the viewer can render even when AlphaFold is unreachable.
const FALLBACK_LABEL: StudioProtein = {
  gene: "Custom / Offline",
  uniprot: "",
  desc: "AlphaFold coordinates unavailable — displaying offline fallback helix.",
  log2fc: null,
  fdr: null,
  ev: null,
  score: null,
};

export function ProteinStudio({ proteins }: ProteinStudioProps) {
  const [uniprotId, setUniprotId] = useState(proteins[0]?.uniprot ?? "");
  const [customId, setCustomId] = useState("");
  const [style, setStyle] = useState("cartoon");
  const [spin, setSpin] = useState(true);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">("loading");

  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const viewerRef = useRef<any>(null);
  const styleRef = useRef(style);
  const spinRef = useRef(spin);
  styleRef.current = style;
  spinRef.current = spin;

  // The proteins prop changes when a new dataset is parsed.
  useEffect(() => {
    setUniprotId(proteins[0]?.uniprot ?? "");
  }, [proteins]);

  const applyStyle = () => {
    const molViewer = viewerRef.current;
    const $3Dmol = window.$3Dmol;
    if (!molViewer || !$3Dmol) return;
    molViewer.setStyle({}, {});
    if (styleRef.current === "cartoon") {
      molViewer.setStyle({}, { cartoon: { color: "#FFB085" } });
    } else if (styleRef.current === "surface") {
      molViewer.setStyle({}, { cartoon: { color: "#FF7B54" } });
      molViewer.addSurface($3Dmol.SurfaceType.VDW, { opacity: 0.7, color: "#FFB085" });
    } else if (styleRef.current === "sphere") {
      molViewer.setStyle({}, { sphere: { color: "#FFB085", scale: 0.8 } });
    } else if (styleRef.current === "stick") {
      molViewer.setStyle({}, { stick: { color: "#FFB085", radius: 0.25 } });
    }
    molViewer.render();
  };

  const renderStructure = (pdbData: string) => {
    const molViewer = viewerRef.current;
    if (!molViewer) return;
    molViewer.clear();
    molViewer.addModel(pdbData, "pdb");
    applyStyle();
    molViewer.zoomTo();
    molViewer.render();
    if (spinRef.current) molViewer.spin("y", 0.8);
  };

  const loadProtein = async (targetId: string) => {
    setUniprotId(targetId);
    setStatus("loading");

    if (!viewerRef.current && containerRef.current && window.$3Dmol) {
      viewerRef.current = window.$3Dmol.createViewer(containerRef.current, {
        backgroundColor: "#030305",
      });
    }
    if (!viewerRef.current) return;

    try {
      const res = await fetch(alphaFoldPdbUrl(targetId));
      if (!res.ok) throw new Error("AlphaFold fetch failed");
      const pdbData = await res.text();
      renderStructure(pdbData);
      setStatus("ready");
    } catch {
      renderStructure(fallbackPdbData);
      setStatus("fallback");
    }
  };

  // Load the 3Dmol engine once, then the initially selected protein.
  useEffect(() => {
    let cancelled = false;
    loadThreeDMol()
      .then(() => {
        if (cancelled || !containerRef.current || !window.$3Dmol) return;
        viewerRef.current = window.$3Dmol.createViewer(containerRef.current, {
          backgroundColor: "#030305",
        });
        return loadProtein(uniprotId);
      })
      .catch(() => setStatus("fallback"));

    return () => {
      cancelled = true;
      viewerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSpin = () => {
    const next = !spin;
    setSpin(next);
    if (viewerRef.current) viewerRef.current.spin(next ? "y" : false, 0.8);
  };

  const submitCustom = () => {
    const id = customId.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(id)) return;
    setCustomId("");
    void loadProtein(id);
  };

  const match = useMemo<StudioProtein>(() => {
    if (!uniprotId) return FALLBACK_LABEL;
    const fromDataset = proteins.find((p) => p.uniprot === uniprotId);
    if (fromDataset) return fromDataset;
    const fromDemo = candidates.find((c) => c.uniprot === uniprotId);
    if (fromDemo) {
      return {
        gene: fromDemo.gene,
        uniprot: fromDemo.uniprot,
        desc: fromDemo.desc,
        log2fc: fromDemo.log2fc,
        fdr: Number(fromDemo.fdr),
        ev: fromDemo.ev === "True",
        score: fromDemo.score,
      };
    }
    return {
      gene: "Custom target",
      uniprot: uniprotId,
      desc: "Structure fetched from the AlphaFold Protein Structure Database.",
      log2fc: null,
      fdr: null,
      ev: null,
      score: null,
    };
  }, [proteins, uniprotId]);

  return (
    <div className="glass-card space-y-4 rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-primary/15 pb-4">
        <div>
          <h3 className="font-title text-xl font-bold text-primary">3D Molecular Architecture Studio</h3>
          <p className="text-xs text-muted-foreground">
            AlphaFold DB predicted coordinates rendered in real-time WebGL
            {status === "fallback" && <span className="ml-2 text-primary">• offline fallback structure</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="font-mono-code text-xs text-accent">Target:</label>
            <select
              value={uniprotId}
              onChange={(e) => void loadProtein(e.target.value)}
              className="max-w-56 rounded-lg border border-input bg-secondary px-3 py-1.5 text-xs font-semibold text-primary outline-none transition focus:border-primary"
            >
              {proteins.map((p) => (
                <option key={p.uniprot} value={p.uniprot}>
                  {p.gene} (UniProt: {p.uniprot || "n/a"})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="font-mono-code text-xs text-accent">Render:</label>
            <select
              value={style}
              onChange={(e) => {
                setStyle(e.target.value);
                setTimeout(applyStyle, 0);
              }}
              className="rounded-lg border border-input bg-secondary px-3 py-1.5 text-xs font-semibold text-white outline-none"
            >
              {STYLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleSpin}
            className="rounded-lg border border-primary/30 bg-secondary px-3 py-1.5 font-mono-code text-xs text-primary transition hover:bg-primary/20"
          >
            Spin: {spin ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="font-mono-code text-xs text-accent">Any UniProt ID:</label>
        <input
          type="text"
          value={customId}
          onChange={(e) => setCustomId(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submitCustom();
          }}
          placeholder="e.g. P06731"
          className="w-40 rounded-lg border border-input bg-secondary px-3 py-1.5 font-mono-code text-xs text-white outline-none transition focus:border-primary"
        />
        <button
          type="button"
          onClick={submitCustom}
          disabled={!/^[A-Z0-9]{4,12}$/.test(customId.trim().toUpperCase())}
          className="rounded-lg bg-primary px-4 py-1.5 font-mono-code text-xs font-semibold text-primary-foreground transition enabled:hover:brightness-110 disabled:opacity-40"
        >
          Load Structure
        </button>
      </div>

      <div className="relative h-[520px] w-full overflow-hidden rounded-2xl border border-primary/20 bg-[oklch(0.11_0.005_285)]">
        <div ref={containerRef} className="h-full w-full" />

        {status === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center font-mono-code text-xs text-primary">
            <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
            <span className="ml-3">Resolving AlphaFold coordinates...</span>
          </div>
        )}

        <div className="glass-card pointer-events-none absolute bottom-4 left-4 max-w-sm space-y-2 rounded-xl border border-primary/30 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-title text-lg font-bold text-primary">{match.gene}</span>
            {match.uniprot && (
              <span className="rounded bg-black/50 px-2 py-0.5 font-mono-code text-xs text-white">{match.uniprot}</span>
            )}
          </div>
          <p className="text-xs text-accent-foreground/80">{match.desc}</p>
          <div className="flex items-center space-x-3 font-mono-code text-[11px] text-primary">
            {match.log2fc !== null && (
              <span>
                Log2FC: <strong className="text-white">{match.log2fc >= 0 ? "+" : ""}{match.log2fc.toFixed(2)}</strong>
              </span>
            )}
            {match.fdr !== null && (
              <span>
                FDR: <strong className="text-white">{formatFdr(match.fdr)}</strong>
              </span>
            )}
            {match.ev !== null && (
              <span>
                EV Cargo: <strong className={match.ev ? "text-success" : "text-muted-foreground"}>
                  {match.ev ? "Validated" : "Not reported"}
                </strong>
              </span>
            )}
            {match.score !== null && (
              <span>
                Rubric: <strong className="text-white">{match.score}/10</strong>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { candidates, fallbackPdbData, alphaFoldPdbUrl } from "@/lib/proteopipe/data";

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

export function ProteinStudio() {
  const [uniprotId, setUniprotId] = useState(candidates[0].uniprot);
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

  const applyStyle = () => {
    const molViewer = viewerRef.current;
    if (!molViewer) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const $3Dmol = window.$3Dmol;
    molViewer.setStyle({}, {});
    if (styleRef.current === "cartoon") {
      molViewer.setStyle({}, { cartoon: { color: "#FFB085" } });
    } else if (styleRef.current === "surface") {
      molViewer.setStyle({}, { cartoon: { color: "#FF7B54" } });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

  // Load the 3Dmol engine, then the initially selected protein.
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

  const loadProtein = async (targetId: string) => {
    const match = candidates.find((c) => c.uniprot === targetId) ?? candidates[0];
    setUniprotId(match.uniprot);
    setStatus("loading");

    if (!viewerRef.current && containerRef.current && window.$3Dmol) {
      viewerRef.current = window.$3Dmol.createViewer(containerRef.current, {
        backgroundColor: "#030305",
      });
    }
    if (!viewerRef.current) return;

    try {
      const res = await fetch(alphaFoldPdbUrl(match.uniprot));
      if (!res.ok) throw new Error("AlphaFold fetch failed");
      const pdbData = await res.text();
      renderStructure(pdbData);
      setStatus("ready");
    } catch {
      renderStructure(fallbackPdbData);
      setStatus("fallback");
    }
  };

  const toggleSpin = () => {
    const next = !spin;
    setSpin(next);
    if (viewerRef.current) viewerRef.current.spin(next ? "y" : false, 0.8);
  };

  const match = candidates.find((c) => c.uniprot === uniprotId) ?? candidates[0];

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

        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <label className="font-mono-code text-xs text-accent">Target:</label>
            <select
              value={uniprotId}
              onChange={(e) => loadProtein(e.target.value)}
              className="rounded-lg border border-input bg-secondary px-3 py-1.5 text-xs font-semibold text-primary outline-none transition focus:border-primary"
            >
              {candidates.slice(0, 5).map((c) => (
                <option key={c.uniprot} value={c.uniprot}>
                  {c.gene} (Score: {c.score}/10)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center space-x-2">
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

      <div className="relative h-[520px] w-full overflow-hidden rounded-2xl border border-primary/20 bg-[oklch(0.11_0.005_285)]">
        <div ref={containerRef} className="h-full w-full" />

        {status === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center font-mono-code text-xs text-primary">
            <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
            <span className="ml-3">Resolving AlphaFold coordinates...</span>
          </div>
        )}

        <div className="glass-card pointer-events-none absolute bottom-4 left-4 max-w-sm space-y-2 rounded-xl border border-primary/30 p-4">
          <div className="flex items-center justify-between">
            <span className="font-title text-lg font-bold text-primary">{match.gene}</span>
            <span className="rounded bg-black/50 px-2 py-0.5 font-mono-code text-xs text-white">{match.uniprot}</span>
          </div>
          <p className="text-xs text-accent-foreground/80">{match.desc}</p>
          <div className="flex items-center space-x-3 font-mono-code text-[11px] text-primary">
            <span>
              Log2FC: <strong className="text-white">+{match.log2fc.toFixed(2)}</strong>
            </span>
            <span>
              EV Cargo: <strong className="text-success">Validated</strong>
            </span>
            <span>
              Rubric: <strong className="text-white">{match.score}/10</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

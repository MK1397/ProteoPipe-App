import { useRef } from "react";
import { MAX_UPLOAD_BYTES } from "@/lib/proteopipe/data";

export interface PipelineHudState {
  visible: boolean;
  stage: string;
  pct: number;
  logs: string[];
}

interface UploadViewProps {
  hud: PipelineHudState;
  onFileSelected: (file: File) => void;
  onDemoSelected: () => void;
}

export function UploadView({ hud, onFileSelected, onDemoSelected }: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <main className="relative z-10 flex flex-1 flex-col items-center justify-center p-6">
      <div className="w-full max-w-3xl space-y-8 text-center">
        {/* Hero titles */}
        <div className="space-y-3">
          <div className="mb-2 inline-flex items-center space-x-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono-code text-xs text-primary">
            <span>● DEEP EXTRACTION & BIOINFORMATICS PIPELINE</span>
          </div>
          <h2 className="font-title text-4xl leading-tight font-bold tracking-wide text-white md:text-5xl">
            Next-Generation Proteome <br />
            <span className="peach-neon-text text-primary">Harmonization & Rubric Scoring</span>
          </h2>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-accent md:text-base">
            Ingest multi-omics archives, raw CPTAC LFQ matrices, and mass spectrometry digests up to
            300 MB directly inside browser memory.
          </p>
        </div>

        {/* Holographic dropzone */}
        <div
          className="group glass-card glass-card-hover relative flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-primary/35 p-10 transition-all duration-300 md:p-14"
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            className="absolute inset-0 z-30 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
            }}
          />

          <div className="radar-pulse pointer-events-none relative mb-6 flex h-24 w-24 items-center justify-center rounded-full border border-primary/40 bg-secondary shadow-2xl shadow-primary/20 transition duration-300 group-hover:scale-110">
            <svg className="h-10 w-10 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>

          <div className="pointer-events-none space-y-2">
            <p className="text-xl font-semibold tracking-wide text-white">
              Drag & Drop proteomic archive here, or{" "}
              <span className="text-primary underline decoration-primary/50 underline-offset-4">browse files</span>
            </p>
            <p className="font-mono-code text-xs text-muted-foreground">
              Accepts <span className="text-white">.ZIP, .TAR, .CSV, .TSV, .XLSX, .CCT</span> • Limit:{" "}
              <span className="text-primary">300 MB</span>
            </p>
          </div>

          <div className="pointer-events-none mt-6">
            <span className="inline-flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[oklch(0.77_0.11_48)] to-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition group-hover:shadow-primary/40">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>Select Local Archive</span>
            </span>
          </div>
        </div>

        {/* Quick launch demo */}
        <div className="flex items-center justify-center space-x-3 text-xs">
          <span className="text-muted-foreground">No ZIP ready?</span>
          <button
            type="button"
            onClick={onDemoSelected}
            className="inline-flex items-center space-x-2 rounded-lg border border-primary/30 bg-secondary px-4 py-2 font-mono-code text-primary transition duration-200 hover:bg-primary/20 hover:text-white"
          >
            <span>⚡ Instant Load Sample CRC Cohort (3,734 Proteins)</span>
          </button>
        </div>

        {/* Live terminal progress HUD */}
        {hud.visible && (
          <div className="glass-card space-y-4 rounded-2xl border border-primary/40 p-6 text-left">
            <div className="flex items-center justify-between font-mono-code text-xs">
              <div className="flex items-center space-x-2">
                <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
                <span className="font-semibold text-white">{hud.stage}</span>
              </div>
              <span className="text-sm font-bold text-primary">{hud.pct}%</span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full border border-primary/20 bg-muted p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[oklch(0.72_0.14_43)] via-[oklch(0.77_0.11_48)] to-primary shadow-md shadow-primary/50 transition-all duration-300"
                style={{ width: `${hud.pct}%` }}
              />
            </div>

            <div className="custom-scrollbar h-40 space-y-1.5 overflow-y-auto rounded-xl border border-primary/15 bg-[oklch(0.11_0.005_285)] p-4 font-mono-code text-xs text-accent">
              <div className="text-primary">&gt; ProteoPipe client-side engine initialized. Ready.</div>
              {hud.logs.map((line, i) => (
                <div key={i}>
                  <span className="text-primary">&gt;</span> {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export function exceedsUploadLimit(bytes: number) {
  return bytes > MAX_UPLOAD_BYTES;
}

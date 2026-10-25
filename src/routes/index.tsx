import { useCallback, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ParticleCanvas } from "@/components/proteopipe/ParticleCanvas";
import { UploadView, exceedsUploadLimit, type PipelineHudState } from "@/components/proteopipe/UploadView";
import { Dashboard } from "@/components/proteopipe/Dashboard";
import { pipelineStages } from "@/lib/proteopipe/data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ProteoPipe by Mk tech | Next-Gen Protein Analysis Engine" },
      {
        name: "description",
        content:
          "Ingest proteomic archives and raw CPTAC LFQ matrices, harmonize multi-omics evidence, and score colorectal cancer biomarker candidates with rubric analytics, 3D molecular views and a 12-sheet Excel export.",
      },
      { property: "og:title", content: "ProteoPipe by Mk tech | Next-Gen Protein Analysis Engine" },
      {
        property: "og:description",
        content:
          "Next-generation proteome harmonization and rubric scoring: volcano analytics, AlphaFold 3D studio and an evidence matrix, all in the browser.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProteoPipeApp,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function ProteoPipeApp() {
  const [phase, setPhase] = useState<"upload" | "dashboard">("upload");
  const [hud, setHud] = useState<PipelineHudState>({
    visible: false,
    stage: "Stage 1/5: Extracting Archive Manifest...",
    pct: 0,
    logs: [],
  });

  const runPipeline = useCallback(async (fileName: string, fileSize: number, fileBlob: File | null) => {
    if (exceedsUploadLimit(fileSize)) {
      alert(
        `Archive exceeds maximum allowable ceiling of 300 MB (${(fileSize / (1024 * 1024)).toFixed(1)} MB).`,
      );
      return;
    }

    setHud({
      visible: true,
      stage: "Stage 1/5: Extracting Archive Manifest...",
      pct: 0,
      logs: [`Ingesting archive: ${fileName} (${(fileSize / (1024 * 1024)).toFixed(2)} MB)...`],
    });

    for (const stage of pipelineStages) {
      setHud((prev) => ({ ...prev, stage: stage.label, pct: stage.pct }));
      await sleep(stage.delay);
      const lines = await stage.logs(fileName, fileBlob);
      setHud((prev) => ({ ...prev, logs: [...prev.logs, ...lines] }));
    }

    await sleep(700);
    setPhase("dashboard");
  }, []);

  const handleFile = useCallback(
    (file: File) => void runPipeline(file.name, file.size, file),
    [runPipeline],
  );

  const handleDemo = useCallback(
    () => void runPipeline("CRC_Cohort_Proteomics_Master.zip", 148 * 1024 * 1024, null),
    [runPipeline],
  );

  return (
    <div className="relative flex min-h-screen flex-col">
      <ParticleCanvas />

      {/* Sticky cybernetic header */}
      <header className="sticky top-0 z-50 flex items-center justify-between border-b border-primary/15 bg-[oklch(0.16_0.01_280)]/80 px-8 py-4 backdrop-blur-md">
        <div className="flex items-center space-x-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[oklch(0.77_0.11_48)] to-primary p-[1px] shadow-lg shadow-primary/20">
            <div className="flex h-full w-full items-center justify-center rounded-[11px] bg-[oklch(0.13_0.008_285)]">
              <svg className="h-5 w-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
                />
              </svg>
            </div>
          </div>
          <div>
            <div className="flex items-baseline space-x-2">
              <h1 className="font-brand peach-neon-text text-2xl font-bold tracking-wider text-primary">
                PROTEOPIPE
              </h1>
              <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono-code text-xs text-primary">
                v2.4 Pro
              </span>
            </div>
            <p className="font-title mt-[-2px] text-[11px] tracking-widest text-accent italic">by Mk tech</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="hidden items-center space-x-2 rounded-full border border-primary/25 bg-secondary/90 px-3 py-1.5 font-mono-code text-xs sm:flex">
            <span className="h-2 w-2 animate-ping rounded-full bg-primary" />
            <span className="text-accent-foreground/70">
              BioGraph AI Engine: <strong className="text-primary">SYNCHRONIZED</strong>
            </span>
          </div>
        </div>
      </header>

      {phase === "upload" ? (
        <UploadView hud={hud} onFileSelected={handleFile} onDemoSelected={handleDemo} />
      ) : (
        <Dashboard />
      )}
    </div>
  );
}

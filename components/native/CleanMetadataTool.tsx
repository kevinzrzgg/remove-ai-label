"use client";

import { useCallback, useRef, useState } from "react";
import {
  cleanFile,
  scanAIFields,
  extOf,
  mimeOf,
  SUPPORTED,
  FREE_MAX_BYTES,
  CleanError,
  type FoundField,
} from "@/lib/meta-clean";
import { buildSampleJpeg, buildSampleHeic, buildSampleMp4 } from "@/lib/meta-samples";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type FileEntry = { name: string; ext: string; mime: string; bytes: Uint8Array; size: number };
type Report = {
  found: FoundField[];
  kept: string[];
  rescan: number;
  url: string;
  size: number;
};

const SAMPLES = [
  { id: "jpeg", name: "sunset-portrait.jpg", make: buildSampleJpeg },
  { id: "heic", name: "IMG_4032.heic", make: buildSampleHeic },
  { id: "mp4", name: "ai-clip.mp4", make: buildSampleMp4 },
] as const;

type SampleId = (typeof SAMPLES)[number]["id"];

function prettyBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function fmtLabel(ext: string): string {
  return ext === "jpg" ? "JPG" : ext.toUpperCase();
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function CleanMetadataTool({ strings: t }: { strings: UiStrings }) {
  const [phase, setPhase] = useState<"idle" | "ready" | "working" | "success" | "error">("idle");
  const [file, setFile] = useState<FileEntry | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errCode, setErrCode] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const fileRef = useRef<FileEntry | null>(null);
  const urlRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);

  const resetOutput = useCallback(() => {
    if (typeof urlRef.current === "string") {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setReport(null);
    setStage(0);
    setProgress(0);
  }, []);

  const adopt = useCallback((entry: FileEntry | null) => {
    fileRef.current = entry;
    setFile(entry);
    setPhase(entry ? "ready" : "idle");
    setError(null);
    setErrCode(null);
  }, []);

  const handleFile = useCallback(
    async (f: File): Promise<FileEntry | null> => {
      resetOutput();
      const ext = extOf(f.name);
      if (!(ext in SUPPORTED)) {
        adopt(null);
        setError(t.errUnsupported);
        setErrCode("unsupported");
        setPhase("error");
        return null;
      }
      if (f.size > FREE_MAX_BYTES) {
        adopt(null);
        setError(t.errTooLarge);
        setErrCode("too-large");
        setPhase("error");
        return null;
      }
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const entry: FileEntry = { name: f.name, ext, mime: f.type || mimeOf(ext), bytes, size: f.size };
        adopt(entry);
        return entry;
      } catch {
        adopt(null);
        setError(t.errGeneric);
        setErrCode("generic");
        setPhase("error");
        return null;
      }
    },
    [adopt, resetOutput, t],
  );

  const run = useCallback(
    async (entry?: FileEntry) => {
      const f = entry ?? fileRef.current;
      if (!f || busy) return;
      setBusy(true);
      setError(null);
      setErrCode(null);
      setPhase("working");
      setStage(0);
      setProgress(6);
      await sleep(150);
      try {
        setStage(1);
        setProgress(30);
        await sleep(40);
        const outcome = cleanFile(f.bytes, f.ext);
        await sleep(160);
        setStage(2);
        setProgress(70);
        const cleaned = outcome.bytes ?? f.bytes;
        const left = scanAIFields(cleaned, f.ext);
        await sleep(160);
        setStage(3);
        setProgress(100);
        const blob = new Blob([new Uint8Array(cleaned)], { type: outcome.mime || f.mime });
        if (typeof urlRef.current === "string") URL.revokeObjectURL(urlRef.current);
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setReport({
          found: outcome.found,
          kept: outcome.kept,
          rescan: left.length,
          url,
          size: cleaned.length,
        });
        setPhase("success");
      } catch (err) {
        setError(err instanceof CleanError ? formatMessage(t.errCorrupt, { label: fmtLabel(f.ext) }) : t.errGeneric);
        setErrCode(err instanceof CleanError ? "corrupt" : "generic");
        setPhase("error");
      } finally {
        setBusy(false);
      }
    },
    [busy, t],
  );

  const loadSample = useCallback(
    async (id: SampleId) => {
      const s = SAMPLES.find((x) => x.id === id);
      if (!s || busy) return;
      const bytes = s.make();
      const f = new File([new Uint8Array(bytes)], s.name, { type: mimeOf(extOf(s.name)) });
      const entry = await handleFile(f);
      if (entry) void run(entry);
    },
    [busy, handleFile, run],
  );

  const removeFile = useCallback(() => {
    resetOutput();
    adopt(null);
  }, [adopt, resetOutput]);

  const stageItems = [
    { label: t.stageRead, detail: t.stageReadDetail },
    { label: t.stageClean, detail: t.stageCleanDetail },
    { label: t.stageRescan, detail: t.stageRescanDetail },
    { label: t.stageDone, detail: t.stageDoneDetail },
  ];
  const current = stageItems[Math.min(stage, stageItems.length - 1)];
  const primaryLabel =
    busy && current
      ? current.detail
      : phase === "ready"
        ? t.removeNow
        : t.chooseFileFirst;

  return (
    <>
    <section
      className="tool"
      id="tool"
      aria-label={t.toolLabel}
      data-capability="clean-metadata"
      data-operation="tool-spec"
      data-state={phase}
      data-error={errCode ?? undefined}
    >
      {file === null ? (
        <div
          className={over ? "drop is-over" : "drop"}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            data-tool-input="source"
            aria-label={t.filePickerAria}
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,.jpg,.jpeg,.png,.webp,.heic,.heif,.mp4,.mov"
            onClick={() => {
              // Clear on open, not on change: the picker then accepts the same
              // file twice, while the input keeps the chosen file afterwards.
              if (inputRef.current) inputRef.current.value = "";
            }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
          <p>{t.dropHead}</p>
          <span className="small">{t.dropSub}</span>
          <button
            ref={chooseRef}
            type="button"
            className="btn pri"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
          >
            {t.chooseFile}
          </button>
        </div>
      ) : (
        <div className="file">
          <b>{file.name}</b>
          <span className="fmeta">
            {fmtLabel(file.ext)} · {prettyBytes(file.size)}
          </span>
          <button type="button" className="rm" onClick={removeFile}>
            {t.removeFile}
          </button>
        </div>
      )}

      {error !== null && (
        <p className="err" data-tool-error role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className={"btn pri" + (phase === "ready" && !busy ? "" : " dim")}
        data-tool-primary
        data-tool-action="primary"
        data-jtbd-action="remove"
        aria-busy={busy || undefined}
        onClick={() => {
          if (busy) return;
          if (phase === "ready") {
            void run();
            return;
          }
          setError(t.chooseFileFirst);
          setErrCode("no-file");
          setPhase("error");
          chooseRef.current?.focus();
        }}
      >
        {primaryLabel}
      </button>

      <div className="bar" aria-hidden={phase !== "working" ? true : undefined}>
        <ol className="stages">
          {stageItems.map((s, i) => (
            <li key={s.label} className={i < stage ? "ok" : i === stage ? "on" : undefined}>
              <span className="dot" aria-hidden="true" />
              {s.label}
              <span className="sr-only">{s.detail}</span>
            </li>
          ))}
        </ol>
        <div
          className="track"
          role="progressbar"
          aria-label={t.progressLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <div className="fill" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="res" data-tool-report data-state={report ? "done" : phase === "working" ? "working" : "idle"}>
        <h2>{t.reportTitle}</h2>
        <div className="cols">
          <div className="col">
            <h3>
              {t.beforeCol}
              {report && report.found.length > 0
                ? ` · ${formatMessage(t.beforeCount, { n: report.found.length })}`
                : ""}
            </h3>
            <ul>
              {report && report.found.length > 0 ? (
                report.found.map((f) => (
                  <li key={f.name} className="receipt-strike is-done">
                    {f.name}
                    {f.detail ? <span className="fdetail">{f.detail}</span> : null}
                  </li>
                ))
              ) : (
                <li className="none">{t.nothingToRemove}</li>
              )}
            </ul>
            {report && report.kept.length > 0 ? (
              <p className="kept">
                {t.keptLine} {report.kept.join(" · ")}
              </p>
            ) : null}
          </div>
          <div className="col">
            <h3>{t.afterCol}</h3>
            <p className="after-big">{report ? formatMessage(t.rescanLine, { n: report.rescan }) : ""}</p>
            <p className="after-sub">
              {t.pixelsUnchanged}
              {report ? ` · ${fmtLabel(file?.ext ?? "jpg")} · ${prettyBytes(report.size)}` : ""}
            </p>
          </div>
        </div>
        <div className="lines">
          <span className="warn">
            <b>{t.notRemovedTitle}:</b> {t.warnSynthid}
          </span>
          <span className="warn">
            <b>{t.notRemovedTitle}:</b> {t.warnVisibleWatermark}
          </span>
          <span>{t.platformMayRelabel}</span>
        </div>
        {report ? (
          <>
            <div className="take">
              <a className="btn dl" href={report.url} download={file?.name ?? "cleaned"}>
                {t.download}
              </a>
              <span className="fmeta">
                {file?.name} · {prettyBytes(report.size)}
              </span>
            </div>
            <p className="hint">
              {t.wholeSetHint}{" "}
              <a className="link" href="/pricing/">
                {t.wholeSetLink}
              </a>
            </p>
          </>
        ) : null}
        <p className="foot">{t.fixedPixelNote}</p>
      </div>
    </section>

    <div className="samples">
      <span>{t.samplesTitle}</span>
      <span className="slinks">
        {SAMPLES.map((s) => (
          <button key={s.id} type="button" className="slink" data-sample={s.id} onClick={() => void loadSample(s.id)}>
            {s.id === "jpeg" ? t.sampleJpeg : s.id === "heic" ? t.sampleHeic : t.sampleMp4}
          </button>
        ))}
      </span>
      <span className="fmeta">{t.samplesNote}</span>
    </div>
    </>
  );
}

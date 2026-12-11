"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";

import type { ResumeAnalysis } from "@/lib/analysis-schema";
import type { HiringAssessment } from "@/lib/hiring-schema";
import { HiringReport } from "@/components/hiring-report";
import { Report, type ReportMeta } from "@/components/report";

// Keep in sync with the server limits in extract-pdf.ts and job-description.ts.
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_JD_FILE_BYTES = 400 * 1024;
const MAX_JOB_DESCRIPTION_CHARS = 6_000;

const STEPS = ["Reading your resume", "Analyzing with AI", "Preparing your report"] as const;
// How far the bar sits during each step. It only reaches 100% when the
// report is actually ready.
const STEP_PROGRESS = [18, 85, 100];

export type Mode = "seeker" | "recruiter";

type Result =
  | { mode: "seeker"; analysis: ResumeAnalysis; meta: ReportMeta }
  | { mode: "recruiter"; assessment: HiringAssessment; meta: ReportMeta };

const COPY: Record<Mode, { title: string; intro: string; resume: string; button: string }> = {
  seeker: {
    title: "Analyze your resume",
    intro: "Drop in a PDF to get your review. It's read once, analyzed, and never stored.",
    resume: "Drop your resume PDF here",
    button: "Analyze resume",
  },
  recruiter: {
    title: "Screen a candidate",
    intro:
      "Add the job description you're hiring for and the candidate's resume. Folio checks each requirement and suggests interview questions.",
    resume: "Drop the candidate's resume PDF here",
    button: "Screen candidate",
  },
};

export function Analyzer() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode: Mode = searchParams.get("mode") === "hiring" ? "recruiter" : "seeker";
  const copy = COPY[mode];

  const [file, setFile] = useState<File | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [jdOpen, setJdOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null); // null = not loading
  const [result, setResult] = useState<Result | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const jdInputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const loading = step !== null;
  const showJd = mode === "recruiter" || jdOpen;
  const hasJd = jdFile !== null || jobDescription.trim().length > 0;
  const canSubmit = file !== null && !loading && (mode === "seeker" || hasJd);

  function switchMode(next: Mode) {
    if (next === mode || loading) return;
    setError(null);
    router.replace(next === "recruiter" ? "/analyze?mode=hiring" : "/analyze", { scroll: false });
  }

  function chooseFile(candidate: File | undefined) {
    if (!candidate) return;
    setError(null);
    const isPdf =
      candidate.type === "application/pdf" || candidate.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please choose a PDF file for the resume.");
      return;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      setError("That PDF is too large. The limit is 4 MB.");
      return;
    }
    setFile(candidate);
  }

  function chooseJdFile(candidate: File | undefined) {
    if (!candidate) return;
    setError(null);
    const name = candidate.name.toLowerCase();
    const ok =
      candidate.type === "application/pdf" ||
      candidate.type === "text/plain" ||
      name.endsWith(".pdf") ||
      name.endsWith(".txt");
    if (!ok) {
      setError("The job description file must be a PDF or .txt file.");
      return;
    }
    if (candidate.size > MAX_JD_FILE_BYTES) {
      setError("The job description file is too large. The limit is 400 KB.");
      return;
    }
    setJdFile(candidate);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (!loading) chooseFile(event.dataTransfer.files[0]);
  }

  async function analyze() {
    if (!canSubmit || !file) return;
    setError(null);
    setStep(0);
    timers.current.push(setTimeout(() => setStep((s) => (s === 0 ? 1 : s)), 700));

    const body = new FormData();
    body.append("resume", file);
    body.append("mode", mode);
    if (showJd) {
      if (jdFile) body.append("jobDescriptionFile", jdFile);
      else if (jobDescription.trim()) body.append("jobDescription", jobDescription.trim());
    }

    try {
      const response = await fetch("/api/analyze", { method: "POST", body });
      const data = await response.json().catch(() => null);

      if (!response.ok || !(data?.analysis || data?.assessment)) {
        throw new Error(data?.error ?? "Something went wrong. Please try again.");
      }

      setStep(2);
      timers.current.push(
        setTimeout(() => {
          setResult(data as Result);
          setStep(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }, 450),
      );
    } catch (err) {
      setStep(null);
      setError(
        err instanceof TypeError
          ? "Couldn't reach the server. Check your connection and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
      );
    }
  }

  function reset() {
    // Keep the job description: recruiters usually screen several
    // candidates for the same role.
    setResult(null);
    setFile(null);
    setError(null);
    setStep(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (result?.mode === "seeker") {
    return <Report analysis={result.analysis} meta={result.meta} onReset={reset} />;
  }
  if (result?.mode === "recruiter") {
    return <HiringReport assessment={result.assessment} meta={result.meta} onReset={reset} />;
  }

  return (
    <div className="fade-in mx-auto max-w-xl">
      <ModeSwitch mode={mode} onChange={switchMode} disabled={loading} />

      <h1 className="mt-8 font-serif text-5xl tracking-tight">{copy.title}</h1>
      <p className="mt-3 leading-relaxed text-muted">{copy.intro}</p>

      {/* Recruiters start from the role, so the job description comes first. */}
      <div className="mt-8 flex flex-col gap-6">
        <div className={mode === "recruiter" ? "order-1" : "order-2"}>
          {showJd ? (
            <JobDescriptionInput
              required={mode === "recruiter"}
              text={jobDescription}
              onText={setJobDescription}
              file={jdFile}
              onPickFile={() => jdInputRef.current?.click()}
              onRemoveFile={() => setJdFile(null)}
              onClose={
                mode === "seeker"
                  ? () => {
                      setJdOpen(false);
                      setJobDescription("");
                      setJdFile(null);
                    }
                  : undefined
              }
              disabled={loading}
            />
          ) : (
            <button
              type="button"
              onClick={() => setJdOpen(true)}
              disabled={loading}
              className="text-sm text-muted transition-colors hover:text-fg"
            >
              <span className="text-accent">+</span> Add a job description{" "}
              <span className="text-muted/70">(optional)</span>
            </button>
          )}
        </div>

        <div className={mode === "recruiter" ? "order-2" : "order-1"}>
          {mode === "recruiter" && <FieldLabel>Candidate resume</FieldLabel>}
          {file ? (
            <div className="rounded-xl border border-line bg-surface p-5">
              <div className="flex items-center gap-4 rounded-lg border border-line bg-bg p-4">
                <FileIcon />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-sm">{file.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted">{formatBytes(file.size)}</p>
                </div>
                {!loading && (
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    aria-label="Remove file"
                    className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-fg"
                  >
                    ✕
                  </button>
                )}
              </div>

              {loading && (
                <div className="mt-5" aria-live="polite">
                  <div className="flex justify-between font-mono text-xs text-muted">
                    <span>{STEPS[step]}…</span>
                    <span>
                      {step + 1}/{STEPS.length}
                    </span>
                  </div>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{
                        width: `${STEP_PROGRESS[step]}%`,
                        transition: `width ${step === 1 ? 8 : 0.4}s ease-out`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex cursor-pointer flex-col items-center rounded-xl border-[1.5px] border-dashed px-6 py-14 text-center transition-colors ${
                dragging
                  ? "border-accent bg-accent-soft"
                  : "border-line bg-surface hover:border-accent/60"
              }`}
            >
              <UploadIcon />
              <p className="mt-4 font-medium">{copy.resume}</p>
              <p className="mt-1 text-sm text-muted">or click to browse · PDF only, max 4 MB</p>
              <span className="mt-5 rounded-md border border-line bg-bg px-4 py-2 text-sm font-medium">
                Browse files
              </span>
            </div>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          chooseFile(e.target.files?.[0]);
          e.target.value = ""; // allow choosing the same file again
        }}
      />
      <input
        ref={jdInputRef}
        type="file"
        accept="application/pdf,.pdf,text/plain,.txt"
        className="hidden"
        onChange={(e) => {
          chooseJdFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={analyze}
        disabled={!canSubmit}
        className="mt-6 w-full rounded-md bg-accent py-3 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {loading ? "Analyzing…" : copy.button}
      </button>
      {mode === "recruiter" && !loading && (!file || !hasJd) && (
        <p className="mt-2 text-center text-xs text-muted">
          Add both the job description and a resume to continue.
        </p>
      )}
    </div>
  );
}

function ModeSwitch({
  mode,
  onChange,
  disabled,
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
  disabled: boolean;
}) {
  const options: { value: Mode; label: string }[] = [
    { value: "seeker", label: "I'm applying" },
    { value: "recruiter", label: "I'm hiring" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Who is using Folio"
      className="inline-flex rounded-lg border border-line bg-surface p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={mode === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-4 py-1.5 text-sm transition-colors ${
            mode === o.value ? "bg-accent text-accent-fg" : "text-muted hover:text-fg"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function JobDescriptionInput({
  required,
  text,
  onText,
  file,
  onPickFile,
  onRemoveFile,
  onClose,
  disabled,
}: {
  required: boolean;
  text: string;
  onText: (value: string) => void;
  file: File | null;
  onPickFile: () => void;
  onRemoveFile: () => void;
  onClose?: () => void;
  disabled: boolean;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <FieldLabel htmlFor={file ? undefined : "job-description"}>
          Job description{" "}
          {!required && <span className="font-normal text-muted">(optional)</span>}
        </FieldLabel>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="text-xs text-muted hover:text-fg"
          >
            Remove
          </button>
        )}
      </div>

      {file ? (
        <div className="flex items-center gap-4 rounded-lg border border-line bg-surface p-4">
          <FileIcon />
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-sm">{file.name}</p>
            <p className="mt-0.5 font-mono text-xs text-muted">{formatBytes(file.size)}</p>
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={onRemoveFile}
              aria-label="Remove job description file"
              className="grid size-8 place-items-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <>
          <textarea
            id="job-description"
            value={text}
            onChange={(e) => onText(e.target.value)}
            maxLength={MAX_JOB_DESCRIPTION_CHARS}
            disabled={disabled}
            rows={7}
            placeholder={
              required
                ? "Paste the job description for the role you're hiring for."
                : "Paste the job post here to see how well your resume matches it."
            }
            className="w-full resize-y rounded-lg border border-line bg-surface p-3 text-sm leading-relaxed outline-none placeholder:text-muted/70 focus:border-accent disabled:opacity-60"
          />
          <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-muted">
            <button
              type="button"
              onClick={onPickFile}
              disabled={disabled}
              className="transition-colors hover:text-fg"
            >
              or <span className="text-accent underline underline-offset-2">upload a PDF / TXT</span>
            </button>
            <span>
              {text.length.toLocaleString()} / {MAX_JOB_DESCRIPTION_CHARS.toLocaleString()}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium">
      {children}
    </label>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function UploadIcon() {
  return (
    <svg
      className="size-7 text-muted"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
    </svg>
  );
}

function FileIcon() {
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-subtle text-muted">
      <svg
        className="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    </span>
  );
}

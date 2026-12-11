"use client";

import { useState, type ReactNode } from "react";

import type { ResumeAnalysis, SectionStatus } from "@/lib/analysis-schema";
import { Eyebrow, ScoreBar, ScoreRing, Tag, scoreTone, type Tone } from "@/components/ui";

export type ReportMeta = {
  fileName: string;
  pages: number;
  truncated: boolean;
  hasJobDescription: boolean;
  jobDescriptionSource: "text" | "file" | null;
  jobDescriptionTruncated: boolean;
  model: string;
};

const SCORE_ROWS: { key: keyof ResumeAnalysis["scores"]; label: string; hint: string }[] = [
  { key: "formatting", label: "Formatting", hint: "Layout, consistency, length" },
  { key: "content", label: "Content", hint: "Clarity and relevance" },
  { key: "impact", label: "Impact", hint: "Results, numbers, ownership" },
  { key: "atsReadiness", label: "ATS readiness", hint: "Can hiring software read it" },
];

const SECTION_TONE: Record<SectionStatus, { tone: Tone; label: string }> = {
  strong: { tone: "good", label: "Strong" },
  needs_work: { tone: "fair", label: "Needs work" },
  missing: { tone: "weak", label: "Missing" },
};

export function Report({
  analysis,
  meta,
  onReset,
}: {
  analysis: ResumeAnalysis;
  meta: ReportMeta;
  onReset: () => void;
}) {
  const { jobMatch } = analysis;

  return (
    <div className="fade-in space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <Eyebrow>Your report</Eyebrow>
          <h1 className="mt-2 font-serif text-5xl tracking-tight">Resume review</h1>
          <p className="mt-2 font-mono text-xs text-muted">
            {meta.fileName} · {meta.pages} {meta.pages === 1 ? "page" : "pages"}
            {meta.hasJobDescription && " · with job description"}
          </p>
        </div>
        <ReportActions onReset={onReset} resetLabel="↺ Analyze another" />
      </div>

      <TruncationNotes meta={meta} />

      {/* Overview */}
      <Card>
        <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-center">
          <div className="flex flex-col items-center gap-3">
            <ScoreRing score={analysis.overallScore} size={150} label="Overall" />
            <Tag tone={scoreTone(analysis.overallScore)} />
          </div>
          <div>
            <p className="font-serif text-xl leading-snug sm:text-2xl">{analysis.summary}</p>
            <table className="mt-6 w-full text-sm">
              <tbody>
                {SCORE_ROWS.map(({ key, label, hint }) => {
                  const score = analysis.scores[key];
                  return (
                    <tr key={key} className="border-t border-line">
                      <td className="py-3 pr-4">
                        <span className="block whitespace-nowrap">{label}</span>
                        <span className="hidden font-mono text-[11px] text-muted sm:block">
                          {hint}
                        </span>
                      </td>
                      <td className="w-full py-3 pr-4">
                        <ScoreBar score={score} />
                      </td>
                      <td className="py-3 pr-3 text-right font-mono">{score}</td>
                      <td className="hidden py-3 text-right sm:table-cell">
                        <Tag tone={scoreTone(score)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      {/* Job match */}
      {jobMatch ? (
        <Card>
          <div className="grid gap-8 md:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-center gap-3">
              <ScoreRing score={jobMatch.score} size={110} label="Match" />
            </div>
            <div className="space-y-5">
              <CardTitle eyebrow="Job match" title="How you fit this role" />
              <KeywordList
                title={`Matched · ${jobMatch.matchedKeywords.length}`}
                tone="good"
                words={jobMatch.matchedKeywords}
                empty="No clear matches found."
              />
              <KeywordList
                title={`Missing · ${jobMatch.missingKeywords.length}`}
                tone="weak"
                words={jobMatch.missingKeywords}
                empty="Nothing important missing."
              />
            </div>
          </div>
        </Card>
      ) : (
        <p className="rounded-lg border border-dashed border-line px-5 py-4 text-sm text-muted">
          Tip: add a job description next time to see which of its keywords your resume covers.
        </p>
      )}

      {/* Strengths and weaknesses */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle eyebrow="Strengths" title="What's working" />
          <PointList items={analysis.strengths} tone="good" />
        </Card>
        <Card>
          <CardTitle eyebrow="Weaknesses" title="What to fix" />
          <PointList items={analysis.weaknesses} tone="weak" />
        </Card>
      </div>

      {/* Rewrites */}
      {analysis.rewrites.length > 0 && (
        <Card>
          <CardTitle eyebrow="Rewrites" title="Stronger bullet points" />
          <p className="mt-2 text-sm text-muted">
            Placeholders like <span className="font-mono">[X%]</span> mark where a real number of
            yours belongs.
          </p>
          <ol className="mt-6 space-y-6">
            {analysis.rewrites.map((r, i) => (
              <li key={i} className="space-y-2">
                <p className="rounded-md bg-bad-soft px-4 py-3 font-mono text-[13px] leading-relaxed text-bad">
                  <span aria-hidden>− </span>
                  {r.original}
                </p>
                <div className="flex items-start gap-2 rounded-md bg-accent-soft px-4 py-3">
                  <p className="flex-1 font-mono text-[13px] leading-relaxed text-accent">
                    <span aria-hidden>+ </span>
                    {r.improved}
                  </p>
                  <CopyButton text={r.improved} />
                </div>
                <p className="px-1 text-xs text-muted">
                  <span className="font-mono tracking-wider uppercase">Why · </span>
                  {r.reason}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* Sections */}
      {analysis.sections.length > 0 && (
        <Card>
          <CardTitle eyebrow="Sections" title="Section checklist" />
          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="font-mono text-[10.5px] tracking-wider text-muted uppercase">
                <th className="pb-3 text-left font-medium">Section</th>
                <th className="pb-3 text-left font-medium">Status</th>
                <th className="hidden pb-3 text-left font-medium sm:table-cell">Note</th>
              </tr>
            </thead>
            <tbody>
              {analysis.sections.map((s, i) => {
                const { tone, label } = SECTION_TONE[s.status];
                return (
                  <tr key={`${s.name}-${i}`} className="border-t border-line align-top">
                    <td className="py-3 pr-4 whitespace-nowrap">{s.name}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <Tag tone={tone}>{label}</Tag>
                    </td>
                    <td className="hidden py-3 text-muted sm:table-cell">{s.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <p className="pt-2 text-center font-mono text-[11px] text-muted">
        AI feedback can be wrong. Treat it as a second opinion. · {meta.model}
      </p>
    </div>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-xl border border-line bg-surface p-6 sm:p-8">{children}</section>;
}

export function CardTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-1.5 font-serif text-3xl tracking-tight">{title}</h2>
    </div>
  );
}

export function PointList({ items, tone }: { items: string[]; tone: "good" | "weak" }) {
  return (
    <ul className="mt-5 space-y-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-sm leading-relaxed">
          <span
            className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded font-mono text-[11px] ${
              tone === "good" ? "bg-accent-soft text-accent" : "bg-bad-soft text-bad"
            }`}
            aria-hidden
          >
            {tone === "good" ? "✓" : "!"}
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

export function KeywordList({
  title,
  tone,
  words,
  empty,
}: {
  title: string;
  tone: "good" | "weak";
  words: string[];
  empty: string;
}) {
  const chip = tone === "good" ? "bg-accent-soft text-accent" : "bg-bad-soft text-bad";
  return (
    <div>
      <p className="font-mono text-[10.5px] tracking-wider text-muted uppercase">{title}</p>
      {words.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {words.map((w, i) => (
            <li key={`${w}-${i}`} className={`rounded px-2 py-1 font-mono text-xs ${chip}`}>
              {tone === "good" ? "✓" : "−"} {w}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      )}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (e.g. non-HTTPS); the text is still selectable.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="shrink-0 rounded px-2 py-1 font-mono text-[11px] text-accent transition-colors hover:bg-accent/10 print:hidden"
      aria-label="Copy improved bullet"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function TruncationNotes({ meta }: { meta: ReportMeta }) {
  if (!meta.truncated && !meta.jobDescriptionTruncated) return null;
  return (
    <div className="space-y-2">
      {meta.truncated && (
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          The resume is very long, so only the first part was reviewed.
        </p>
      )}
      {meta.jobDescriptionTruncated && (
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          The job description file is very long, so only the first 6,000 characters were used.
        </p>
      )}
    </div>
  );
}

/** Header buttons on a report: save as PDF (via print) and start over. */
export function ReportActions({ onReset, resetLabel }: { onReset: () => void; resetLabel: string }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors hover:bg-subtle"
      >
        Save as PDF
      </button>
      <button
        type="button"
        onClick={onReset}
        className="rounded-md bg-fg px-4 py-2 text-sm font-medium text-bg transition-opacity hover:opacity-85"
      >
        {resetLabel}
      </button>
    </div>
  );
}

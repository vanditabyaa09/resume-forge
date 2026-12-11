"use client";

import type { HiringAssessment, RequirementStatus, Verdict } from "@/lib/hiring-schema";
import {
  Card,
  CardTitle,
  KeywordList,
  PointList,
  TruncationNotes,
  type ReportMeta,
} from "@/components/report";
import { Eyebrow, ScoreRing, Tag, type Tone } from "@/components/ui";

const VERDICT: Record<Verdict, { tone: Tone; label: string; icon: string }> = {
  interview: { tone: "good", label: "Interview", icon: "✓" },
  maybe: { tone: "fair", label: "Maybe", icon: "◐" },
  pass: { tone: "weak", label: "Pass", icon: "✕" },
};

const STATUS: Record<RequirementStatus, { tone: Tone; label: string; icon: string }> = {
  met: { tone: "good", label: "Met", icon: "✓" },
  partial: { tone: "fair", label: "Partial", icon: "◐" },
  not_met: { tone: "weak", label: "Not met", icon: "✕" },
};

const VERDICT_BOX: Record<Tone, string> = {
  good: "bg-accent-soft text-accent",
  fair: "bg-warn-soft text-warn",
  weak: "bg-bad-soft text-bad",
};

export function HiringReport({
  assessment: a,
  meta,
  onReset,
}: {
  assessment: HiringAssessment;
  meta: ReportMeta;
  onReset: () => void;
}) {
  const verdict = VERDICT[a.verdict];
  const musts = a.requirements.filter((r) => r.priority === "must");
  const mustsMet = musts.filter((r) => r.status === "met").length;

  return (
    <div className="fade-in space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <Eyebrow>Candidate screen</Eyebrow>
          <h1 className="mt-2 font-serif text-5xl tracking-tight">Hiring report</h1>
          <p className="mt-2 font-mono text-xs text-muted">
            {meta.fileName} · {meta.pages} {meta.pages === 1 ? "page" : "pages"} · against your
            job description
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors hover:bg-subtle"
        >
          ↺ Screen another candidate
        </button>
      </div>

      <TruncationNotes meta={meta} />

      {/* Verdict */}
      <Card>
        <div className="grid gap-8 md:grid-cols-[auto_1fr] md:items-center">
          <div className="flex flex-col items-center gap-3">
            <ScoreRing score={a.fitScore} size={150} label="Fit" />
          </div>
          <div>
            <div
              className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 font-mono text-sm font-medium tracking-wider uppercase ${VERDICT_BOX[verdict.tone]}`}
            >
              <span aria-hidden>{verdict.icon}</span> {verdict.label}
            </div>
            <p className="mt-3 text-sm text-muted">{a.verdictReason}</p>
            <p className="mt-5 font-serif text-xl leading-snug sm:text-2xl">{a.summary}</p>
            {musts.length > 0 && (
              <p className="mt-5 font-mono text-xs text-muted">
                Must-haves met: <span className="text-fg">{mustsMet}</span> / {musts.length}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Requirements */}
      {a.requirements.length > 0 && (
        <Card>
          <CardTitle eyebrow="Requirements" title="Checked against the resume" />
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {a.requirements.map((r, i) => {
              const s = STATUS[r.status];
              return (
                <li key={i} className="grid gap-2 py-4 sm:grid-cols-[1fr_auto] sm:gap-6">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {r.requirement}
                      <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] font-normal tracking-wider text-muted uppercase">
                        {r.priority === "must" ? "Must-have" : "Nice-to-have"}
                      </span>
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{r.evidence}</p>
                    {r.evidenceSource === "skills_list_only" && (
                      <p className="mt-1.5 font-mono text-[10.5px] tracking-wider text-warn uppercase">
                        Skills list only · not shown in a project or role
                      </p>
                    )}
                  </div>
                  <div className="sm:pt-0.5">
                    <Tag tone={s.tone}>
                      {s.icon} {s.label}
                    </Tag>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Strengths and gaps */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle eyebrow="Strengths" title="Relevant strengths" />
          <PointList items={a.strengths} tone="good" />
        </Card>
        <Card>
          <CardTitle eyebrow="Gaps" title="Gaps and risks" />
          <PointList items={a.gaps} tone="weak" />
        </Card>
      </div>

      {/* Keywords */}
      <Card>
        <CardTitle eyebrow="Keywords" title="Skills from the job description" />
        <div className="mt-5 space-y-5">
          <KeywordList
            title={`Shown · ${a.matchedKeywords.length}`}
            tone="good"
            words={a.matchedKeywords}
            empty="No clear matches found."
          />
          <KeywordList
            title={`Missing · ${a.missingKeywords.length}`}
            tone="weak"
            words={a.missingKeywords}
            empty="Nothing important missing."
          />
        </div>
      </Card>

      {/* Interview questions */}
      {a.interviewQuestions.length > 0 && (
        <Card>
          <CardTitle eyebrow="Interview" title="Questions to ask" />
          <ol className="mt-6 space-y-5">
            {a.interviewQuestions.map((q, i) => (
              <li key={i} className="flex gap-4">
                <span className="font-mono text-sm text-accent">0{i + 1}</span>
                <div>
                  <p className="leading-relaxed">{q.question}</p>
                  <p className="mt-1 font-mono text-[11px] tracking-wide text-muted uppercase">
                    Checks · {q.purpose}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <p className="pt-2 text-center font-mono text-[11px] leading-relaxed text-muted">
        AI screening can be wrong and is judged on job-relevant skills only. Use it to support,
        not replace, your own review. · {meta.model}
      </p>
    </div>
  );
}

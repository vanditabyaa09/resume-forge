import Link from "next/link";
import type { ReactNode } from "react";

import { Eyebrow, ScoreBar, Tag, scoreTone } from "@/components/ui";

export default function Home() {
  return (
    <main>
      <Hero />
      <TwoWays />
      <Features />
      <Privacy />
      <HowItWorks />
    </main>
  );
}

/* ------------------------------------------------------------------ Hero */

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-14 px-6 pt-20 pb-24 lg:grid-cols-[1.15fr_1fr] lg:pt-28">
      <div className="fade-in">
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 font-mono text-[11px] tracking-wider text-muted uppercase">
          <span className="size-1.5 rounded-full bg-accent" />
          AI resume review
        </span>
        <h1 className="mt-6 font-serif text-[3.4rem] leading-[1.02] tracking-tight sm:text-7xl">
          Your resume,
          <br />
          <em className="text-accent">honestly</em> reviewed.
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
          Upload a PDF and get a clear scorecard in seconds: what works, what&apos;s missing for
          the job you want, and stronger versions of your weakest bullet points. Hiring? Screen
          candidates against your job description.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link
            href="/analyze"
            className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90"
          >
            Analyze my resume <span aria-hidden>→</span>
          </Link>
          <ul className="flex gap-5 font-mono text-xs text-muted">
            <li>✓ PDF up to 4 MB</li>
            <li>✓ Nothing stored</li>
            <li>✓ No sign-up</li>
          </ul>
        </div>
      </div>

      <SampleReport />
    </section>
  );
}

function SampleReport() {
  const rows = [
    { label: "Overall quality", score: 74, note: "Solid foundation" },
    { label: "ATS readiness", score: 81, note: "Parses cleanly" },
    { label: "Job match", score: 68, note: "3 keywords missing" },
    { label: "Impact", score: 46, note: "Few results stated" },
  ];

  return (
    <div className="fade-in rounded-xl border border-line bg-surface p-6 shadow-[0_1px_0_rgba(0,0,0,0.02)] [animation-delay:120ms]">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <span className="flex items-center gap-2 font-mono text-sm">
          <span className="size-2 rounded-full bg-accent" />
          sample_resume.pdf
        </span>
        <span className="font-mono text-[11px] text-muted">Example report</span>
      </div>

      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="font-mono text-[10.5px] tracking-wider text-muted uppercase">
            <th className="py-3 text-left font-medium">Area</th>
            <th className="py-3 text-left font-medium">Score</th>
            <th className="hidden py-3 text-right font-medium sm:table-cell">Finding</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="py-3">{r.label}</td>
              <td className="py-3">
                <span className="flex items-center gap-2">
                  <span className="w-6 font-mono">{r.score}</span>
                  <Tag tone={scoreTone(r.score)} />
                </span>
              </td>
              <td className="hidden py-3 text-right font-mono text-xs text-muted sm:table-cell">
                {r.note}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-5 font-mono text-[10.5px] tracking-wider text-muted uppercase">
        Suggested rewrite
      </p>
      <div className="mt-2 space-y-1.5 font-mono text-xs">
        <p className="rounded-md bg-bad-soft px-3 py-2 text-bad">− Responsible for the team website.</p>
        <p className="rounded-md bg-accent-soft px-3 py-2 text-accent">
          + Rebuilt the team website in Next.js, cutting load time by [X%].
        </p>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Two ways */

function TwoWays() {
  const ways = [
    {
      eyebrow: "For job seekers",
      title: "Improve your resume",
      points: [
        "Scores for formatting, content, impact and ATS readiness",
        "Optional job match with missing keywords",
        "Rewritten bullet points you can copy",
      ],
      href: "/analyze",
      cta: "Analyze my resume",
    },
    {
      eyebrow: "For recruiters",
      title: "Screen a candidate",
      points: [
        "Fit score with an interview / maybe / pass verdict",
        "Each requirement checked, with evidence from the resume",
        "Interview questions that probe the gaps",
      ],
      href: "/analyze?mode=hiring",
      cta: "Screen a candidate",
    },
  ];

  return (
    <section className="mx-auto max-w-6xl px-6 pb-8">
      <div className="grid gap-5 md:grid-cols-2">
        {ways.map((w) => (
          <article key={w.title} className="flex flex-col rounded-xl border border-line bg-surface p-7">
            <Eyebrow>{w.eyebrow}</Eyebrow>
            <h2 className="mt-2 font-serif text-3xl tracking-tight">{w.title}</h2>
            <ul className="mt-4 flex-1 space-y-2 text-sm text-muted">
              {w.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="text-accent" aria-hidden>
                    ✓
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Link
              href={w.href}
              className="mt-6 inline-flex items-center gap-1.5 self-start text-sm font-medium text-accent hover:underline hover:underline-offset-4"
            >
              {w.cta} <span aria-hidden>→</span>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- Features */

function Features() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-20">
      <SectionHeading eyebrow="What Folio checks" title="Four things every recruiter looks at" />

      <div className="mt-10 grid gap-5 md:grid-cols-5">
        <FeatureCard
          className="md:col-span-3"
          title="A four-part score"
          text="Formatting, content, impact and ATS readiness, each scored out of 100, with a short verdict on the whole resume."
        >
          <div className="space-y-3">
            {[
              ["Formatting", 82],
              ["Content", 74],
              ["Impact", 58],
              ["ATS readiness", 88],
            ].map(([label, score]) => (
              <div key={label} className="grid grid-cols-[110px_1fr_28px] items-center gap-3">
                <span className="font-mono text-xs text-muted">{label}</span>
                <ScoreBar score={score as number} />
                <span className="text-right font-mono text-xs">{score}</span>
              </div>
            ))}
          </div>
        </FeatureCard>

        <FeatureCard
          className="md:col-span-2"
          title="Job match"
          text="Paste a job description to see which of its keywords you already show, and which are missing."
        >
          <div className="flex flex-wrap gap-1.5">
            {["Python", "SQL", "React"].map((k) => (
              <Chip key={k} tone="good">
                ✓ {k}
              </Chip>
            ))}
            {["Docker", "AWS"].map((k) => (
              <Chip key={k} tone="weak">
                − {k}
              </Chip>
            ))}
          </div>
        </FeatureCard>

        <FeatureCard
          className="md:col-span-2"
          title="Better bullet points"
          text="Your vaguest bullets, rewritten. Real numbers are kept; placeholders show where a result belongs."
        >
          <p className="font-mono text-xs leading-relaxed text-muted">
            <span className="text-bad line-through decoration-1">Worked on the backend</span>
            <br />
            <span className="text-accent">Built 6 REST endpoints serving [N] users</span>
          </p>
        </FeatureCard>

        <FeatureCard
          className="md:col-span-3"
          title="Section checklist"
          text="Every standard section checked: what's strong, what needs work, and what's missing entirely."
        >
          <ul className="divide-y divide-line rounded-md border border-line">
            {(
              [
                ["Education", "good", "Strong"],
                ["Summary", "fair", "Needs work"],
                ["Experience", "weak", "Missing"],
              ] as const
            ).map(([name, tone, label]) => (
              <li key={name} className="flex items-center justify-between px-3 py-2">
                <span className="font-mono text-xs">{name}</span>
                <Tag tone={tone}>{label}</Tag>
              </li>
            ))}
          </ul>
        </FeatureCard>
      </div>
    </section>
  );
}

function FeatureCard({
  title,
  text,
  children,
  className = "",
}: {
  title: string;
  text: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <article className={`flex flex-col rounded-xl border border-line bg-surface p-6 ${className}`}>
      <h3 className="font-serif text-2xl tracking-tight">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
      <div className="mt-6 flex-1 content-end">{children}</div>
    </article>
  );
}

function Chip({ tone, children }: { tone: "good" | "weak"; children: ReactNode }) {
  const classes = tone === "good" ? "bg-accent-soft text-accent" : "bg-bad-soft text-bad";
  return <span className={`rounded px-2 py-1 font-mono text-xs ${classes}`}>{children}</span>;
}

/* --------------------------------------------------------------- Privacy */

function Privacy() {
  const rows = [
    ["Format", "PDF, up to 4 MB"],
    ["Storage", "None, read in memory"],
    ["AI provider", "Groq · gpt-oss-120b"],
    ["Account", "Not required"],
  ];

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <div className="grid gap-10 rounded-xl border border-line bg-surface p-8 md:grid-cols-2 md:p-12">
        <div>
          <Eyebrow>Privacy</Eyebrow>
          <h2 className="mt-3 font-serif text-4xl tracking-tight">Read once, never kept.</h2>
          <p className="mt-4 max-w-md leading-relaxed text-muted">
            Your PDF is read in memory and discarded. Its text is sent to Groq only to produce
            your review, and Folio doesn&apos;t save your resume or your report.
          </p>
        </div>
        <table className="w-full self-center text-sm">
          <thead>
            <tr className="font-mono text-[10.5px] tracking-wider text-muted uppercase">
              <th className="pb-3 text-left font-medium">Detail</th>
              <th className="pb-3 text-right font-medium">Value</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k} className="border-t border-line">
                <td className="py-3 font-mono text-xs text-muted">{k}</td>
                <td className="py-3 text-right font-mono text-xs">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- How it works */

function HowItWorks() {
  const steps = [
    ["Upload", "Drop in your resume PDF. Add a job description if you have one in mind."],
    ["Analyze", "Folio reads the text and reviews it like a senior recruiter would."],
    ["Improve", "Get your scorecard, missing keywords and rewritten bullet points."],
  ];

  return (
    <section className="mx-auto max-w-6xl px-6 py-20">
      <SectionHeading eyebrow="How it works" title="Three steps, a few seconds" />
      <ol className="mt-10 grid gap-8 md:grid-cols-3">
        {steps.map(([title, text], i) => (
          <li key={title}>
            <span className="font-mono text-sm text-accent">0{i + 1}</span>
            <h3 className="mt-2 font-serif text-2xl tracking-tight">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-14">
        <Link
          href="/analyze"
          className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-3 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90"
        >
          Analyze my resume <span aria-hidden>→</span>
        </Link>
      </div>
    </section>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="border-b border-line pb-6">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{title}</h2>
    </div>
  );
}

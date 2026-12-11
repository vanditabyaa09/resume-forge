import type { ReactNode } from "react";

export type Tone = "good" | "fair" | "weak";

/** 75+ is good, 50-74 fair, under 50 weak. */
export function scoreTone(score: number): Tone {
  if (score >= 75) return "good";
  if (score >= 50) return "fair";
  return "weak";
}

const TONE_LABEL: Record<Tone, string> = { good: "Strong", fair: "Fair", weak: "Weak" };

const TONE_CLASSES: Record<Tone, string> = {
  good: "bg-accent-soft text-accent",
  fair: "bg-warn-soft text-warn",
  weak: "bg-bad-soft text-bad",
};

const TONE_TEXT: Record<Tone, string> = {
  good: "text-accent",
  fair: "text-warn",
  weak: "text-bad",
};

export function toneText(tone: Tone) {
  return TONE_TEXT[tone];
}

/** Small uppercase label above a section heading. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-accent uppercase">
      {children}
    </p>
  );
}

/** A small status pill, e.g. "STRONG" or "MISSING". */
export function Tag({ tone, children }: { tone: Tone; children?: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10.5px] font-medium tracking-wider uppercase ${TONE_CLASSES[tone]}`}
    >
      {children ?? TONE_LABEL[tone]}
    </span>
  );
}

/** Circular score indicator. */
export function ScoreRing({
  score,
  size = 120,
  label,
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const stroke = Math.max(4, Math.round(size / 22));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - score / 100);
  const tone = scoreTone(score);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${TONE_TEXT[tone]} transition-[stroke-dashoffset] duration-700 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif leading-none" style={{ fontSize: size * 0.36 }}>
          {score}
        </span>
        {label && (
          <span className="mt-1 font-mono text-[10px] tracking-wider text-muted uppercase">
            {label}
          </span>
        )}
      </div>
      <span className="sr-only">
        {label ?? "Score"}: {score} out of 100
      </span>
    </div>
  );
}

/** Thin horizontal bar for a 0-100 score. */
export function ScoreBar({ score }: { score: number }) {
  const tone = scoreTone(score);
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
      <div
        className={`h-full rounded-full bg-current ${TONE_TEXT[tone]}`}
        style={{ width: `${score}%` }}
      />
    </div>
  );
}

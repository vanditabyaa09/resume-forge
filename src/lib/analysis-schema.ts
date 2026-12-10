/**
 * The shape of the analysis Groq must return.
 *
 * Groq's strict structured-output mode requires every property to be listed
 * in `required` and every object to set `additionalProperties: false`.
 * Groq doesn't document whether range keywords (minimum, maxItems, ...) are
 * enforced, so ranges live in the descriptions and `normalizeAnalysis`
 * enforces them in code.
 */

const score = (what: string) => ({
  type: "integer",
  description: `${what}. Integer from 0 to 100.`,
});

const stringList = (what: string) => ({
  type: "array",
  items: { type: "string" },
  description: what,
});

export const analysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "overallScore",
    "summary",
    "scores",
    "jobMatch",
    "strengths",
    "weaknesses",
    "rewrites",
    "sections",
  ],
  properties: {
    overallScore: score("Overall resume quality"),
    summary: {
      type: "string",
      description: "2-3 sentence honest verdict on the resume.",
    },
    scores: {
      type: "object",
      additionalProperties: false,
      required: ["formatting", "content", "impact", "atsReadiness"],
      properties: {
        formatting: score("Layout, consistency, length and readability"),
        content: score("Clarity, relevance and completeness"),
        impact: score("Quantified results, strong action verbs, ownership"),
        atsReadiness: score(
          "How well applicant tracking systems can parse it: standard headings, plain text, keywords",
        ),
      },
    },
    jobMatch: {
      type: "object",
      additionalProperties: false,
      required: ["score", "matchedKeywords", "missingKeywords"],
      description:
        "Fit against the job description. If no job description was given, score is null and both lists are empty.",
      properties: {
        score: {
          type: ["integer", "null"],
          description: "Job fit from 0 to 100, or null with no job description.",
        },
        matchedKeywords: stringList(
          "Important skills/keywords from the job description that the resume shows.",
        ),
        missingKeywords: stringList(
          "Important skills/keywords from the job description that the resume lacks.",
        ),
      },
    },
    strengths: stringList("3-5 short, specific strengths."),
    weaknesses: stringList("3-5 short, specific weaknesses."),
    rewrites: {
      type: "array",
      description: "Up to 3 of the weakest bullet points, rewritten.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["original", "improved", "reason"],
        properties: {
          original: {
            type: "string",
            description: "The bullet copied word-for-word from the resume.",
          },
          improved: {
            type: "string",
            description:
              "A stronger version. Use placeholders like [X%] instead of inventing numbers.",
          },
          reason: { type: "string", description: "Why the original is weak, in one line." },
        },
      },
    },
    sections: {
      type: "array",
      description:
        "Checklist of standard resume sections: Contact, Summary, Education, Experience, Projects, Skills, and any others present.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "status", "note"],
        properties: {
          name: { type: "string" },
          status: { type: "string", enum: ["strong", "needs_work", "missing"] },
          note: { type: "string", description: "One-line explanation." },
        },
      },
    },
  },
} as const;

export type SectionStatus = "strong" | "needs_work" | "missing";

export type ResumeAnalysis = {
  overallScore: number;
  summary: string;
  scores: {
    formatting: number;
    content: number;
    impact: number;
    atsReadiness: number;
  };
  /** null when no job description was provided. */
  jobMatch: {
    score: number;
    matchedKeywords: string[];
    missingKeywords: string[];
  } | null;
  strengths: string[];
  weaknesses: string[];
  rewrites: { original: string; improved: string; reason: string }[];
  sections: { name: string; status: SectionStatus; note: string }[];
};

const LIMITS = {
  strengths: 5,
  weaknesses: 5,
  rewrites: 3,
  sections: 10,
  keywords: 15,
};

const clampScore = (n: unknown): number => {
  const value = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return Math.min(100, Math.max(0, Math.round(value)));
};

const cleanList = (list: unknown, max: number): string[] =>
  Array.isArray(list)
    ? list
        .filter((s): s is string => typeof s === "string" && s.trim() !== "")
        .map((s) => s.trim())
        .slice(0, max)
    : [];

const SECTION_STATUSES: SectionStatus[] = ["strong", "needs_work", "missing"];

/**
 * Makes the model's reply safe to send to the page: clamps scores to 0-100,
 * trims lists to their limits, and drops malformed items.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeAnalysis(raw: any, hasJobDescription: boolean): ResumeAnalysis {
  const rewrites = Array.isArray(raw?.rewrites) ? raw.rewrites : [];
  const sections = Array.isArray(raw?.sections) ? raw.sections : [];

  return {
    overallScore: clampScore(raw?.overallScore),
    summary: typeof raw?.summary === "string" ? raw.summary.trim() : "",
    scores: {
      formatting: clampScore(raw?.scores?.formatting),
      content: clampScore(raw?.scores?.content),
      impact: clampScore(raw?.scores?.impact),
      atsReadiness: clampScore(raw?.scores?.atsReadiness),
    },
    jobMatch: hasJobDescription
      ? {
          score: clampScore(raw?.jobMatch?.score),
          matchedKeywords: cleanList(raw?.jobMatch?.matchedKeywords, LIMITS.keywords),
          missingKeywords: cleanList(raw?.jobMatch?.missingKeywords, LIMITS.keywords),
        }
      : null,
    strengths: cleanList(raw?.strengths, LIMITS.strengths),
    weaknesses: cleanList(raw?.weaknesses, LIMITS.weaknesses),
    rewrites: rewrites
      .filter(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (r: any) =>
          typeof r?.original === "string" &&
          typeof r?.improved === "string" &&
          typeof r?.reason === "string",
      )
      .slice(0, LIMITS.rewrites),
    sections: sections
      .filter(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s: any) =>
          typeof s?.name === "string" &&
          typeof s?.note === "string" &&
          SECTION_STATUSES.includes(s?.status),
      )
      .slice(0, LIMITS.sections),
  };
}

/**
 * Recruiter view: how well a candidate fits one specific job description.
 * Same strict-mode rules as analysis-schema.ts (all properties required,
 * additionalProperties false; ranges enforced in normalizeHiring).
 */

export const hiringJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "fitScore",
    "verdict",
    "verdictReason",
    "summary",
    "requirements",
    "strengths",
    "gaps",
    "matchedKeywords",
    "missingKeywords",
    "interviewQuestions",
  ],
  properties: {
    fitScore: {
      type: "integer",
      description: "Overall fit for this role, integer from 0 to 100.",
    },
    verdict: {
      type: "string",
      enum: ["interview", "maybe", "pass"],
      description: "Recommendation for the next hiring step.",
    },
    verdictReason: {
      type: "string",
      description: "One sentence explaining the verdict.",
    },
    summary: {
      type: "string",
      description: "2-3 sentences on how the candidate's background fits this role.",
    },
    requirements: {
      type: "array",
      description:
        "Up to 10 key requirements taken from the job description, each checked against the resume.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["requirement", "priority", "evidenceSource", "status", "evidence"],
        properties: {
          requirement: { type: "string", description: "Short requirement from the job description." },
          priority: {
            type: "string",
            enum: ["must", "nice"],
            description: "must = required; nice = preferred / plus.",
          },
          evidenceSource: {
            type: "string",
            enum: ["project_or_role", "skills_list_only", "not_found"],
            description:
              "Where the resume shows this: in a project, job or achievement; only in a skills list; or nowhere.",
          },
          status: {
            type: "string",
            enum: ["met", "partial", "not_met"],
            description:
              "met = shown in a project/role; partial = only listed as a skill, or only partly shown; not_met = absent.",
          },
          evidence: {
            type: "string",
            description:
              "Where the resume shows it (quote or name the project/role), or what is missing.",
          },
        },
      },
    },
    strengths: {
      type: "array",
      items: { type: "string" },
      description: "3-5 strengths relevant to this role.",
    },
    gaps: {
      type: "array",
      items: { type: "string" },
      description: "3-5 gaps or risks for this role.",
    },
    matchedKeywords: {
      type: "array",
      items: { type: "string" },
      description: "Important skills/keywords from the job description that the resume shows.",
    },
    missingKeywords: {
      type: "array",
      items: { type: "string" },
      description: "Important skills/keywords from the job description that the resume lacks.",
    },
    interviewQuestions: {
      type: "array",
      description: "3-5 questions to ask the candidate, focused on gaps and claims to verify.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "purpose"],
        properties: {
          question: {
            type: "string",
            description: "Asked directly to the candidate, in the second person (\"you\").",
          },
          purpose: { type: "string", description: "What the question checks, in a few words." },
        },
      },
    },
  },
} as const;

export type Verdict = "interview" | "maybe" | "pass";
export type RequirementStatus = "met" | "partial" | "not_met";
export type EvidenceSource = "project_or_role" | "skills_list_only" | "not_found";

export type HiringAssessment = {
  fitScore: number;
  verdict: Verdict;
  verdictReason: string;
  summary: string;
  requirements: {
    requirement: string;
    priority: "must" | "nice";
    evidenceSource: EvidenceSource;
    status: RequirementStatus;
    evidence: string;
  }[];
  strengths: string[];
  gaps: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  interviewQuestions: { question: string; purpose: string }[];
};

const VERDICTS: Verdict[] = ["interview", "maybe", "pass"];
const STATUSES: RequirementStatus[] = ["met", "partial", "not_met"];
const SOURCES: EvidenceSource[] = ["project_or_role", "skills_list_only", "not_found"];

const clampScore = (n: unknown): number => {
  const value = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return Math.min(100, Math.max(0, Math.round(value)));
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

const cleanList = (list: unknown, max: number): string[] =>
  Array.isArray(list)
    ? list
        .filter((s): s is string => typeof s === "string" && s.trim() !== "")
        .map((s) => s.trim())
        .slice(0, max)
    : [];

/** Makes the model's reply safe to render: clamps, trims, drops bad items. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeHiring(raw: any): HiringAssessment {
  const fitScore = clampScore(raw?.fitScore);
  // Fall back to a verdict derived from the score if the model sent nonsense.
  const verdict: Verdict = VERDICTS.includes(raw?.verdict)
    ? raw.verdict
    : fitScore >= 75
      ? "interview"
      : fitScore >= 55
        ? "maybe"
        : "pass";

  const requirements = Array.isArray(raw?.requirements) ? raw.requirements : [];
  const questions = Array.isArray(raw?.interviewQuestions) ? raw.interviewQuestions : [];

  return {
    fitScore,
    verdict,
    verdictReason: str(raw?.verdictReason),
    summary: str(raw?.summary),
    requirements: requirements
      .filter(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (r: any) =>
          typeof r?.requirement === "string" &&
          typeof r?.evidence === "string" &&
          (r?.priority === "must" || r?.priority === "nice") &&
          STATUSES.includes(r?.status) &&
          SOURCES.includes(r?.evidenceSource),
      )
      .slice(0, 10)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((r: any) => ({
        requirement: r.requirement.trim(),
        priority: r.priority,
        evidenceSource: r.evidenceSource,
        status: enforceEvidence(r.status, r.evidenceSource),
        evidence: r.evidence.trim(),
      })),
    strengths: cleanList(raw?.strengths, 5),
    gaps: cleanList(raw?.gaps, 5),
    matchedKeywords: cleanList(raw?.matchedKeywords, 15),
    missingKeywords: cleanList(raw?.missingKeywords, 15),
    interviewQuestions: questions
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((q: any) => typeof q?.question === "string" && typeof q?.purpose === "string")
      .slice(0, 5),
  };
}

/**
 * The status can't claim more than the evidence supports. Enforced in code
 * because the model doesn't reliably apply this rule on its own:
 * - only in a skills list -> at most "partial"
 * - not found anywhere    -> "not_met"
 */
function enforceEvidence(status: RequirementStatus, source: EvidenceSource): RequirementStatus {
  if (source === "not_found") return "not_met";
  if (source === "skills_list_only" && status === "met") return "partial";
  return status;
}

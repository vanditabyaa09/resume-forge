import { describe, expect, it } from "vitest";

import { normalizeHiring } from "@/lib/hiring-schema";

const requirement = (overrides: Record<string, unknown> = {}) => ({
  requirement: " React ",
  priority: "must",
  evidenceSource: "project_or_role",
  status: "met",
  evidence: " Built a React dashboard at Acme. ",
  ...overrides,
});

const validReply = {
  fitScore: 82,
  verdict: "interview",
  verdictReason: "Meets all must-haves.",
  summary: " Strong React candidate. ",
  requirements: [requirement()],
  strengths: ["Shipped a dashboard to 4,000 customers."],
  gaps: ["No GraphQL."],
  matchedKeywords: ["React", "TypeScript"],
  missingKeywords: ["GraphQL"],
  interviewQuestions: [{ question: "Can you walk me through the dashboard?", purpose: "Verify depth." }],
};

describe("normalizeHiring", () => {
  it("passes a valid reply through, trimming text", () => {
    const result = normalizeHiring(validReply);
    expect(result.fitScore).toBe(82);
    expect(result.verdict).toBe("interview");
    expect(result.summary).toBe("Strong React candidate.");
    expect(result.requirements).toEqual([
      {
        requirement: "React",
        priority: "must",
        evidenceSource: "project_or_role",
        status: "met",
        evidence: "Built a React dashboard at Acme.",
      },
    ]);
    expect(result.interviewQuestions).toEqual(validReply.interviewQuestions);
  });

  it.each([
    [90, "interview"],
    [75, "interview"],
    [74, "maybe"],
    [55, "maybe"],
    [54, "pass"],
  ])("derives the verdict from a score of %i when the verdict is invalid", (fitScore, verdict) => {
    expect(normalizeHiring({ ...validReply, fitScore, verdict: "hire!" }).verdict).toBe(verdict);
  });

  it("keeps a valid verdict even if it disagrees with the score", () => {
    expect(normalizeHiring({ ...validReply, fitScore: 30, verdict: "maybe" }).verdict).toBe("maybe");
  });

  describe("evidence rules", () => {
    it("downgrades 'met' to 'partial' when the skill is only in a skills list", () => {
      const result = normalizeHiring({
        ...validReply,
        requirements: [requirement({ evidenceSource: "skills_list_only", status: "met" })],
      });
      expect(result.requirements[0].status).toBe("partial");
    });

    it("forces 'not_met' when no evidence was found", () => {
      const result = normalizeHiring({
        ...validReply,
        requirements: [
          requirement({ evidenceSource: "not_found", status: "met" }),
          requirement({ evidenceSource: "not_found", status: "partial" }),
        ],
      });
      expect(result.requirements.map((r) => r.status)).toEqual(["not_met", "not_met"]);
    });

    it("leaves 'partial' alone for skills-list evidence", () => {
      const result = normalizeHiring({
        ...validReply,
        requirements: [requirement({ evidenceSource: "skills_list_only", status: "partial" })],
      });
      expect(result.requirements[0].status).toBe("partial");
    });
  });

  it("drops requirements with invalid fields", () => {
    const result = normalizeHiring({
      ...validReply,
      requirements: [
        requirement({ priority: "critical" }),
        requirement({ status: "unknown" }),
        requirement({ evidenceSource: "vibes" }),
        requirement({ evidence: 5 }),
        null,
        requirement({ requirement: "TypeScript" }),
      ],
    });
    expect(result.requirements.map((r) => r.requirement)).toEqual(["TypeScript"]);
  });

  it("caps list lengths", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `item ${i}`);
    const result = normalizeHiring({
      ...validReply,
      requirements: Array.from({ length: 14 }, () => requirement()),
      strengths: many(9),
      gaps: many(9),
      matchedKeywords: many(30),
      missingKeywords: many(30),
      interviewQuestions: Array(9).fill(validReply.interviewQuestions[0]),
    });
    expect(result.requirements).toHaveLength(10);
    expect(result.strengths).toHaveLength(5);
    expect(result.gaps).toHaveLength(5);
    expect(result.matchedKeywords).toHaveLength(15);
    expect(result.missingKeywords).toHaveLength(15);
    expect(result.interviewQuestions).toHaveLength(5);
  });

  it("returns a safe 'pass' report for garbage input", () => {
    for (const garbage of [null, undefined, "text", 42, []]) {
      const result = normalizeHiring(garbage);
      expect(result.fitScore).toBe(0);
      expect(result.verdict).toBe("pass");
      expect(result.requirements).toEqual([]);
      expect(result.interviewQuestions).toEqual([]);
    }
  });
});

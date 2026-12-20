import { describe, expect, it } from "vitest";

import { normalizeAnalysis } from "@/lib/analysis-schema";

const validReply = {
  overallScore: 78,
  summary: "  A solid frontend resume.  ",
  scores: { formatting: 80, content: 75, impact: 70, atsReadiness: 85 },
  jobMatch: { score: 72, matchedKeywords: ["React"], missingKeywords: ["GraphQL"] },
  strengths: ["Clear metrics in the Acme role."],
  weaknesses: ["No summary section."],
  rewrites: [{ original: "Worked on UI", improved: "Built [N] UI features", reason: "Vague" }],
  sections: [{ name: "Contact", status: "strong", note: "Complete." }],
};

describe("normalizeAnalysis", () => {
  it("passes a valid reply through, trimming the summary", () => {
    const result = normalizeAnalysis(validReply, true);
    expect(result.overallScore).toBe(78);
    expect(result.summary).toBe("A solid frontend resume.");
    expect(result.jobMatch).toEqual(validReply.jobMatch);
    expect(result.rewrites).toEqual(validReply.rewrites);
    expect(result.sections).toEqual(validReply.sections);
  });

  it("sets jobMatch to null when there's no job description", () => {
    expect(normalizeAnalysis(validReply, false).jobMatch).toBeNull();
  });

  it("clamps scores to whole numbers from 0 to 100", () => {
    const result = normalizeAnalysis(
      { ...validReply, overallScore: 140, scores: { formatting: -5, content: 72.6, impact: NaN, atsReadiness: "90" } },
      false,
    );
    expect(result.overallScore).toBe(100);
    expect(result.scores).toEqual({ formatting: 0, content: 73, impact: 0, atsReadiness: 0 });
  });

  it("drops blank and non-string list items and trims the rest", () => {
    const result = normalizeAnalysis(
      { ...validReply, strengths: ["  Good metrics  ", "", "   ", 42, null, "Clear layout"] },
      false,
    );
    expect(result.strengths).toEqual(["Good metrics", "Clear layout"]);
  });

  it("caps list lengths", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `item ${i}`);
    const rewrite = { original: "a", improved: "b", reason: "c" };
    const section = { name: "S", status: "strong", note: "n" };
    const result = normalizeAnalysis(
      {
        ...validReply,
        strengths: many(9),
        weaknesses: many(9),
        jobMatch: { score: 50, matchedKeywords: many(30), missingKeywords: many(30) },
        rewrites: Array(8).fill(rewrite),
        sections: Array(15).fill(section),
      },
      true,
    );
    expect(result.strengths).toHaveLength(5);
    expect(result.weaknesses).toHaveLength(5);
    expect(result.jobMatch?.matchedKeywords).toHaveLength(15);
    expect(result.jobMatch?.missingKeywords).toHaveLength(15);
    expect(result.rewrites).toHaveLength(3);
    expect(result.sections).toHaveLength(10);
  });

  it("drops malformed rewrites and sections with unknown statuses", () => {
    const result = normalizeAnalysis(
      {
        ...validReply,
        rewrites: [{ original: "a", improved: "b" }, null, validReply.rewrites[0]],
        sections: [
          { name: "Skills", status: "excellent", note: "n" },
          { name: "Education", status: "missing", note: "Not found." },
        ],
      },
      false,
    );
    expect(result.rewrites).toEqual(validReply.rewrites);
    expect(result.sections).toEqual([{ name: "Education", status: "missing", note: "Not found." }]);
  });

  it("returns a safe empty report for garbage input", () => {
    for (const garbage of [null, undefined, "text", 42, []]) {
      const result = normalizeAnalysis(garbage, true);
      expect(result.overallScore).toBe(0);
      expect(result.summary).toBe("");
      expect(result.strengths).toEqual([]);
      expect(result.rewrites).toEqual([]);
      expect(result.jobMatch).toEqual({ score: 0, matchedKeywords: [], missingKeywords: [] });
    }
  });
});

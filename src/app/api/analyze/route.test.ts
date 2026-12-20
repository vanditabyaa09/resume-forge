import { beforeEach, describe, expect, it, vi } from "vitest";

import { ResumeError } from "@/lib/extract-pdf";
import { analyzeResume, assessCandidate, GROQ_MODEL } from "@/lib/groq";
import { perVisitorLimiter, siteLimiter } from "@/lib/rate-limit";
import { makePdfFile, SAMPLE_RESUME_LINES } from "@/test/make-pdf";

import { POST } from "./route";

// The route is tested for real (form parsing, PDF extraction, validation),
// with only the Groq calls replaced so no API quota is used.
vi.mock("@/lib/groq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/groq")>()),
  analyzeResume: vi.fn(),
  assessCandidate: vi.fn(),
}));

const fakeAnalysis = { overallScore: 77 };
const fakeAssessment = { fitScore: 81, verdict: "interview" };
const JOB_TEXT = "Senior Frontend Engineer. Must have React and TypeScript. Nice to have: AWS.";

function post(fields: Record<string, string | File>, ip?: string): Promise<Response> {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const headers = ip ? { "cf-connecting-ip": ip } : undefined;
  return POST(new Request("http://localhost/api/analyze", { method: "POST", body, headers }));
}

beforeEach(() => {
  perVisitorLimiter.reset();
  siteLimiter.reset();
  vi.mocked(analyzeResume).mockReset().mockResolvedValue(fakeAnalysis as never);
  vi.mocked(assessCandidate).mockReset().mockResolvedValue(fakeAssessment as never);
});

describe("POST /api/analyze: job seeker mode", () => {
  it("analyzes a resume without a job description", async () => {
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES) });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      mode: "seeker",
      analysis: fakeAnalysis,
      meta: {
        fileName: "resume.pdf",
        pages: 1,
        truncated: false,
        hasJobDescription: false,
        jobDescriptionSource: null,
        jobDescriptionTruncated: false,
        model: GROQ_MODEL,
      },
    });
    const [resumeText, jobText] = vi.mocked(analyzeResume).mock.calls[0];
    expect(resumeText).toContain("Frontend Engineer at Acme Corp");
    expect(jobText).toBe("");
    expect(assessCandidate).not.toHaveBeenCalled();
  });

  it("passes a pasted job description through", async () => {
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES), jobDescription: JOB_TEXT });
    const body = await res.json();

    expect(body.meta.hasJobDescription).toBe(true);
    expect(body.meta.jobDescriptionSource).toBe("text");
    expect(vi.mocked(analyzeResume).mock.calls[0][1]).toBe(JOB_TEXT);
  });

  it("treats an unknown mode as job seeker mode", async () => {
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES), mode: "admin" });
    expect((await res.json()).mode).toBe("seeker");
  });
});

describe("POST /api/analyze: recruiter mode", () => {
  it("assesses the candidate against the job description", async () => {
    const res = await post({
      resume: makePdfFile(SAMPLE_RESUME_LINES),
      mode: "recruiter",
      jobDescription: JOB_TEXT,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("recruiter");
    expect(body.assessment).toEqual(fakeAssessment);
    expect(vi.mocked(assessCandidate).mock.calls[0][1]).toBe(JOB_TEXT);
    expect(analyzeResume).not.toHaveBeenCalled();
  });

  it("accepts the job description as a file", async () => {
    const res = await post({
      resume: makePdfFile(SAMPLE_RESUME_LINES),
      mode: "recruiter",
      jobDescriptionFile: new File([JOB_TEXT], "job.txt", { type: "text/plain" }),
    });
    expect((await res.json()).meta.jobDescriptionSource).toBe("file");
  });

  it("requires a job description", async () => {
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES), mode: "recruiter" });

    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/job description/);
    expect(assessCandidate).not.toHaveBeenCalled();
  });
});

describe("POST /api/analyze: errors", () => {
  it("rejects a request that isn't form data", async () => {
    const res = await POST(
      new Request("http://localhost/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resume: "x" }),
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/multipart form data/);
  });

  it("requires a resume", async () => {
    const res = await post({ jobDescription: JOB_TEXT });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/No resume uploaded/);
  });

  it("rejects a resume that isn't a PDF", async () => {
    const res = await post({ resume: new File(["hello"], "resume.txt", { type: "text/plain" }) });
    expect(res.status).toBe(400);
  });

  it("returns 422 for a scanned PDF with no text", async () => {
    const res = await post({ resume: makePdfFile(["Jordan Lee"]) });
    expect(res.status).toBe(422);
    expect(analyzeResume).not.toHaveBeenCalled();
  });

  it("passes on user-facing errors from the analysis with their status", async () => {
    vi.mocked(analyzeResume).mockRejectedValue(new ResumeError("Too many requests right now.", 429));
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES) });

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "Too many requests right now." });
  });

  it("hides unexpected errors behind a generic 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(analyzeResume).mockRejectedValue(new Error("database password is hunter2"));
    const res = await post({ resume: makePdfFile(SAMPLE_RESUME_LINES) });

    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Something went wrong on our side. Please try again.");
  });
});

describe("POST /api/analyze: rate limits", () => {
  const resume = () => makePdfFile(SAMPLE_RESUME_LINES);

  it("returns 429 with Retry-After once the site-wide limit is hit", async () => {
    for (const ip of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) {
      expect((await post({ resume: resume() }, ip)).status).toBe(200);
    }

    const res = await post({ resume: resume() }, "4.4.4.4");

    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await res.json()).error).toMatch(/busy right now/);
    expect(analyzeResume).toHaveBeenCalledTimes(3);
  });

  it("returns 429 once one visitor hits their own limit", async () => {
    // Fill the visitor's allowance directly, spread over 5 minutes so the
    // site-wide limit doesn't trigger first.
    const now = Date.now();
    for (let i = 0; i < 5; i++) perVisitorLimiter.record("9.9.9.9", now - i * 60_000);

    const res = await post({ resume: resume() }, "9.9.9.9");

    expect(res.status).toBe(429);
    expect((await res.json()).error).toMatch(/a lot of analyses/);
    expect(analyzeResume).not.toHaveBeenCalled();
    // Other visitors are fine.
    expect((await post({ resume: resume() }, "8.8.8.8")).status).toBe(200);
  });

  it("doesn't count requests that fail validation", async () => {
    for (let i = 0; i < 6; i++) {
      const res = await post({ resume: new File(["hi"], "resume.txt", { type: "text/plain" }) }, "7.7.7.7");
      expect(res.status).toBe(400);
    }
    expect((await post({ resume: resume() }, "7.7.7.7")).status).toBe(200);
  });
});

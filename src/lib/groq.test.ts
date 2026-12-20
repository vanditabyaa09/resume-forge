import {
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  RateLimitError,
} from "groq-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ResumeError } from "@/lib/extract-pdf";
import { analyzeResume, assessCandidate, GROQ_MODEL } from "@/lib/groq";

// Replace the Groq client with a fake whose replies each test controls.
// The SDK's error classes stay real, so the error mapping is tested properly.
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("groq-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("groq-sdk")>();
  return {
    ...actual,
    default: class {
      chat = { completions: { create } };
    },
  };
});

const reply = (content: unknown, finish_reason = "stop") => ({
  choices: [
    {
      message: { content: typeof content === "string" ? content : JSON.stringify(content) },
      finish_reason,
    },
  ],
  usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
});

async function catchResumeError(promise: Promise<unknown>): Promise<ResumeError> {
  const error = await promise.then(
    () => {
      throw new Error("Expected a ResumeError to be thrown");
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ResumeError);
  return error as ResumeError;
}

beforeEach(() => {
  create.mockReset();
  // Keep expected error logs out of the test output.
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("analyzeResume", () => {
  it("sends the resume and job description and returns a normalized analysis", async () => {
    create.mockResolvedValue(reply({ overallScore: 150, summary: " Good. ", strengths: ["A"] }));

    const result = await analyzeResume("RESUME TEXT", "JOB TEXT");

    expect(result.overallScore).toBe(100);
    expect(result.summary).toBe("Good.");
    expect(result.jobMatch).not.toBeNull();

    const request = create.mock.calls[0][0];
    expect(request.model).toBe(GROQ_MODEL);
    expect(request.temperature).toBe(0);
    expect(request.response_format.json_schema).toMatchObject({ name: "resume_analysis", strict: true });
    const user = request.messages[1].content;
    expect(user).toContain("<resume>\nRESUME TEXT\n</resume>");
    expect(user).toContain("<job_description>\nJOB TEXT\n</job_description>");
  });

  it("tells the model when there's no job description", async () => {
    create.mockResolvedValue(reply({}));

    const result = await analyzeResume("RESUME TEXT", "");

    expect(result.jobMatch).toBeNull();
    const user = create.mock.calls[0][0].messages[1].content;
    expect(user).toContain("No job description was provided.");
    expect(user).not.toContain("<job_description>");
  });
});

describe("assessCandidate", () => {
  it("uses the hiring schema and returns a normalized assessment", async () => {
    create.mockResolvedValue(reply({ fitScore: 80, verdict: "interview" }));

    const result = await assessCandidate("RESUME TEXT", "JOB TEXT");

    expect(result.fitScore).toBe(80);
    expect(result.verdict).toBe("interview");
    expect(create.mock.calls[0][0].response_format.json_schema.name).toBe("hiring_assessment");
  });
});

describe("bad replies", () => {
  it("rejects a reply that was cut off", async () => {
    create.mockResolvedValue(reply({ overallScore: 50 }, "length"));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(502);
    expect(error.message).toMatch(/incomplete/);
  });

  it("rejects an empty reply", async () => {
    create.mockResolvedValue(reply(""));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(502);
  });

  it("rejects a reply that isn't JSON", async () => {
    create.mockResolvedValue(reply("{ not json"));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(502);
    expect(error.message).toMatch(/unexpected format/);
  });
});

describe("Groq errors become messages users can see", () => {
  it("rate limit -> 429 with the retry-after wait", async () => {
    create.mockRejectedValue(
      new RateLimitError(429, undefined, "rate limited", new Headers({ "retry-after": "12.3" })),
    );
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(429);
    expect(error.message).toMatch(/about 13 seconds/);
  });

  it("rate limit without retry-after -> asks to wait a minute", async () => {
    create.mockRejectedValue(new RateLimitError(429, undefined, "rate limited", new Headers()));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.message).toMatch(/a minute/);
  });

  it("timeout -> 504", async () => {
    create.mockRejectedValue(new APIConnectionTimeoutError());
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(504);
  });

  it("bad API key -> 500 without exposing details", async () => {
    create.mockRejectedValue(new AuthenticationError(401, undefined, "invalid key", new Headers()));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(500);
    expect(error.message).not.toMatch(/key/i);
  });

  it("other API errors -> 502", async () => {
    create.mockRejectedValue(new APIError(503, undefined, "overloaded", new Headers()));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(502);
  });

  it("unknown errors -> 500", async () => {
    create.mockRejectedValue(new Error("boom"));
    const error = await catchResumeError(analyzeResume("R", ""));
    expect(error.status).toBe(500);
    expect(error.message).not.toMatch(/boom/);
  });
});

describe("missing API key", () => {
  it("fails with a 500 before calling Groq", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    // Fresh copy of the module, so no client is cached from earlier tests.
    vi.resetModules();
    const { analyzeResume: freshAnalyze } = await import("@/lib/groq");
    const { ResumeError: FreshResumeError } = await import("@/lib/extract-pdf");

    const error = await freshAnalyze("R", "").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(FreshResumeError);
    expect((error as ResumeError).status).toBe(500);
    expect(create).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});

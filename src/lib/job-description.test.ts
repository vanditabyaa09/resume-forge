import { describe, expect, it } from "vitest";

import { ResumeError } from "@/lib/extract-pdf";
import {
  MAX_JOB_DESCRIPTION_CHARS,
  MAX_JOB_DESCRIPTION_FILE_BYTES,
  readJobDescription,
} from "@/lib/job-description";
import { makePdfFile } from "@/test/make-pdf";

const JOB_TEXT =
  "Senior Frontend Engineer. Must have 4+ years of React and TypeScript. Nice to have: Next.js and AWS.";

function form(fields: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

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

describe("readJobDescription", () => {
  it("returns empty text when nothing was sent", async () => {
    expect(await readJobDescription(form({}))).toEqual({
      text: "",
      source: null,
      truncated: false,
    });
  });

  it("treats whitespace-only text as nothing", async () => {
    const result = await readJobDescription(form({ jobDescription: "   \n  " }));
    expect(result.source).toBeNull();
    expect(result.text).toBe("");
  });

  it("reads and trims pasted text", async () => {
    const result = await readJobDescription(form({ jobDescription: `  ${JOB_TEXT}  ` }));
    expect(result).toEqual({ text: JOB_TEXT, source: "text", truncated: false });
  });

  it("rejects pasted text over 6,000 characters", async () => {
    const tooLong = "a".repeat(MAX_JOB_DESCRIPTION_CHARS + 1);
    const error = await catchResumeError(readJobDescription(form({ jobDescription: tooLong })));
    expect(error.message).toMatch(/too long/);
  });

  it("reads a .txt file", async () => {
    const file = new File([JOB_TEXT], "job.txt", { type: "text/plain" });
    const result = await readJobDescription(form({ jobDescriptionFile: file }));
    expect(result).toEqual({ text: JOB_TEXT, source: "file", truncated: false });
  });

  it("reads a PDF file", async () => {
    const file = makePdfFile(["Senior Frontend Engineer", "Must have React and TypeScript experience."], "job.pdf");
    const result = await readJobDescription(form({ jobDescriptionFile: file }));
    expect(result.source).toBe("file");
    expect(result.text).toContain("Must have React and TypeScript");
  });

  it("uses the file when both a file and pasted text are sent", async () => {
    const file = new File([JOB_TEXT], "job.txt", { type: "text/plain" });
    const result = await readJobDescription(
      form({ jobDescription: "Pasted text that should be ignored.", jobDescriptionFile: file }),
    );
    expect(result.text).toBe(JOB_TEXT);
  });

  it("falls back to pasted text when the file input is empty", async () => {
    const empty = new File([], "", { type: "application/octet-stream" });
    const result = await readJobDescription(
      form({ jobDescription: JOB_TEXT, jobDescriptionFile: empty }),
    );
    expect(result.source).toBe("text");
  });

  it("rejects file types other than PDF and .txt", async () => {
    const file = new File([JOB_TEXT], "job.docx", { type: "application/msword" });
    const error = await catchResumeError(readJobDescription(form({ jobDescriptionFile: file })));
    expect(error.message).toMatch(/PDF or \.txt/);
  });

  it("rejects files over 400 KB with a 413", async () => {
    const file = new File(["a".repeat(MAX_JOB_DESCRIPTION_FILE_BYTES + 1)], "job.txt", {
      type: "text/plain",
    });
    const error = await catchResumeError(readJobDescription(form({ jobDescriptionFile: file })));
    expect(error.status).toBe(413);
  });

  it("rejects a .pdf file that isn't really a PDF", async () => {
    const file = new File([JOB_TEXT], "job.pdf", { type: "application/pdf" });
    const error = await catchResumeError(readJobDescription(form({ jobDescriptionFile: file })));
    expect(error.message).toMatch(/isn't a valid PDF/);
  });

  it("rejects a file with too little text", async () => {
    const file = new File(["Engineer"], "job.txt", { type: "text/plain" });
    const error = await catchResumeError(readJobDescription(form({ jobDescriptionFile: file })));
    expect(error.status).toBe(422);
  });

  it("cuts long files to 6,000 characters and says so", async () => {
    const file = new File([`${JOB_TEXT} `.repeat(100)], "job.txt", { type: "text/plain" });
    const result = await readJobDescription(form({ jobDescriptionFile: file }));
    expect(result.truncated).toBe(true);
    expect(result.text.length).toBe(MAX_JOB_DESCRIPTION_CHARS);
  });
});

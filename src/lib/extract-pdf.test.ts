import { describe, expect, it } from "vitest";

import {
  cleanText,
  extractResumeText,
  MAX_FILE_BYTES,
  ResumeError,
  validatePdf,
} from "@/lib/extract-pdf";
import { makePdfFile, SAMPLE_RESUME_LINES } from "@/test/make-pdf";

/** Runs fn and returns the ResumeError it throws, failing if it doesn't. */
async function catchResumeError(fn: () => unknown): Promise<ResumeError> {
  try {
    await fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ResumeError);
    return error as ResumeError;
  }
  throw new Error("Expected a ResumeError to be thrown");
}

describe("validatePdf", () => {
  it("accepts a normal PDF", () => {
    expect(() => validatePdf(makePdfFile(SAMPLE_RESUME_LINES))).not.toThrow();
  });

  it("accepts a .pdf name even when the browser sends no MIME type", () => {
    const file = new File(["%PDF-1.4"], "Resume.PDF", { type: "" });
    expect(() => validatePdf(file)).not.toThrow();
  });

  it("rejects files that aren't PDFs", async () => {
    const file = new File(["hello"], "resume.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const error = await catchResumeError(() => validatePdf(file));
    expect(error.message).toMatch(/as a PDF/);
    expect(error.status).toBe(400);
  });

  it("rejects empty files", async () => {
    const file = new File([], "resume.pdf", { type: "application/pdf" });
    const error = await catchResumeError(() => validatePdf(file));
    expect(error.message).toMatch(/empty/);
  });

  it("rejects files over 4 MB with a 413", async () => {
    const file = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "big.pdf", {
      type: "application/pdf",
    });
    const error = await catchResumeError(() => validatePdf(file));
    expect(error.status).toBe(413);
  });
});

describe("extractResumeText", () => {
  it("extracts the text and page count", async () => {
    const result = await extractResumeText(makePdfFile(SAMPLE_RESUME_LINES));
    expect(result.pages).toBe(1);
    expect(result.truncated).toBe(false);
    expect(result.text).toContain("Frontend Engineer at Acme Corp");
    expect(result.text).toContain("cut load time by 40%");
  });

  it("rejects a renamed file that isn't really a PDF", async () => {
    const file = new File(["just some text pretending"], "resume.pdf", {
      type: "application/pdf",
    });
    const error = await catchResumeError(() => extractResumeText(file));
    expect(error.message).toMatch(/isn't a valid PDF/);
  });

  it("rejects a corrupted PDF with a 422", async () => {
    const file = new File(["%PDF-1.4\nthis is not a real pdf body"], "resume.pdf", {
      type: "application/pdf",
    });
    const error = await catchResumeError(() => extractResumeText(file));
    expect(error.status).toBe(422);
  });

  it("rejects PDFs with too little text, like scanned images", async () => {
    const error = await catchResumeError(() => extractResumeText(makePdfFile(["Jordan Lee"])));
    expect(error.status).toBe(422);
    expect(error.message).toMatch(/scanned image/);
  });

  it("cuts very long resumes to 12,000 characters", async () => {
    const line = "Delivered a measurable improvement to a production system for customers.";
    const result = await extractResumeText(makePdfFile(Array(250).fill(line)));
    expect(result.truncated).toBe(true);
    expect(result.pages).toBe(5);
    expect(result.text.length).toBe(12_000);
  });
});

describe("cleanText", () => {
  it("normalises line endings and collapses spaces and tabs", () => {
    expect(cleanText("a\r\nb\rc   d\t\te")).toBe("a\nb\nc d e");
  });

  it("trims spaces around line breaks", () => {
    expect(cleanText("one   \n   two")).toBe("one\ntwo");
  });

  it("keeps at most one blank line in a row", () => {
    expect(cleanText("one\n\n\n\n\ntwo")).toBe("one\n\ntwo");
  });

  it("trims the whole string", () => {
    expect(cleanText("\n\n  hello  \n\n")).toBe("hello");
  });
});

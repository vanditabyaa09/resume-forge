import { extractText, getDocumentProxy } from "unpdf";

import { cleanText, ResumeError } from "@/lib/extract-pdf";

// ~1,500 tokens. Keeps one request inside Groq's free-tier per-minute limit.
export const MAX_JOB_DESCRIPTION_CHARS = 6_000;

// Small on purpose: resume (max 4 MB) + this must stay under Vercel's
// 4.5 MB request limit. Job description files are rarely over 100 KB.
export const MAX_JOB_DESCRIPTION_FILE_BYTES = 400 * 1024;

const MIN_JOB_DESCRIPTION_CHARS = 50;

export type JobDescription = {
  text: string;
  source: "text" | "file" | null;
  truncated: boolean;
};

/**
 * Reads the job description from the form: an uploaded PDF/TXT file wins
 * over pasted text. Returns empty text when neither was given.
 */
export async function readJobDescription(formData: FormData): Promise<JobDescription> {
  const file = formData.get("jobDescriptionFile");
  if (file instanceof File && file.size > 0) {
    return readJobDescriptionFile(file);
  }

  const field = formData.get("jobDescription");
  const text = typeof field === "string" ? field.trim() : "";
  if (text.length > MAX_JOB_DESCRIPTION_CHARS) {
    throw new ResumeError(
      "The job description is too long. Please keep it under 6,000 characters.",
    );
  }
  return { text, source: text ? "text" : null, truncated: false };
}

async function readJobDescriptionFile(file: File): Promise<JobDescription> {
  const name = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  const isTxt = file.type === "text/plain" || name.endsWith(".txt");

  if (!isPdf && !isTxt) {
    throw new ResumeError("The job description file must be a PDF or .txt file.");
  }
  if (file.size > MAX_JOB_DESCRIPTION_FILE_BYTES) {
    throw new ResumeError("The job description file is too large. The limit is 400 KB.", 413);
  }

  let raw: string;
  if (isPdf) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
      throw new ResumeError("The job description file isn't a valid PDF.");
    }
    try {
      const pdf = await getDocumentProxy(bytes);
      raw = (await extractText(pdf, { mergePages: true })).text;
    } catch {
      throw new ResumeError("We couldn't read the job description PDF.", 422);
    }
  } else {
    raw = await file.text();
  }

  const text = cleanText(raw);
  if (text.length < MIN_JOB_DESCRIPTION_CHARS) {
    throw new ResumeError(
      "We couldn't find enough text in the job description file. Try pasting it instead.",
      422,
    );
  }

  // Long job posts are mostly boilerplate at the end (benefits, legal), so
  // keeping the first part is safe.
  const truncated = text.length > MAX_JOB_DESCRIPTION_CHARS;
  return {
    text: truncated ? text.slice(0, MAX_JOB_DESCRIPTION_CHARS) : text,
    source: "file",
    truncated,
  };
}

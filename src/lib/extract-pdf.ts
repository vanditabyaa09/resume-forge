import { extractText, getDocumentProxy } from "unpdf";

// Vercel rejects request bodies over 4.5 MB, so stay safely under that.
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

// Fewer characters than this almost always means a scanned (image-only) PDF.
const MIN_TEXT_CHARS = 200;

// Cap what we keep (~3,000 tokens) so one request fits in the Groq free
// tier's 8,000 tokens-per-minute limit alongside the job description.
const MAX_TEXT_CHARS = 12_000;

/** An error whose message is safe to show to the user. */
export class ResumeError extends Error {
  constructor(
    message: string,
    public status: number = 400,
  ) {
    super(message);
    this.name = "ResumeError";
  }
}

export type ExtractedResume = {
  text: string;
  pages: number;
  truncated: boolean;
};

/** Checks the upload is a real, reasonably sized PDF before we parse it. */
export function validatePdf(file: File): void {
  const looksLikePdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksLikePdf) {
    throw new ResumeError("Please upload your resume as a PDF file.");
  }
  if (file.size === 0) {
    throw new ResumeError("That file is empty.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ResumeError("That PDF is too large. The limit is 4 MB.", 413);
  }
}

/** Pulls plain text out of a PDF and tidies up the whitespace. */
export async function extractResumeText(file: File): Promise<ExtractedResume> {
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Every real PDF starts with "%PDF-"; this catches renamed files.
  const header = new TextDecoder().decode(bytes.subarray(0, 5));
  if (header !== "%PDF-") {
    throw new ResumeError("That file isn't a valid PDF.");
  }

  let rawText: string;
  let pages: number;
  try {
    const pdf = await getDocumentProxy(bytes);
    const result = await extractText(pdf, { mergePages: true });
    rawText = result.text;
    pages = result.totalPages;
  } catch {
    throw new ResumeError(
      "We couldn't read that PDF. It may be corrupted or password-protected.",
      422,
    );
  }

  const text = cleanText(rawText);

  if (text.length < MIN_TEXT_CHARS) {
    throw new ResumeError(
      "We couldn't find enough text in that PDF. If it's a scanned image, please export your resume as a text-based PDF.",
      422,
    );
  }

  const truncated = text.length > MAX_TEXT_CHARS;
  return {
    text: truncated ? text.slice(0, MAX_TEXT_CHARS) : text,
    pages,
    truncated,
  };
}

export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n") // normalise line endings
    .replace(/[ \t ]+/g, " ") // collapse runs of spaces/tabs
    .replace(/ *\n */g, "\n") // trim spaces around line breaks
    .replace(/\n{3,}/g, "\n\n") // at most one blank line in a row
    .trim();
}

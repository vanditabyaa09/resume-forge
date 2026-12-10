import { extractResumeText, ResumeError, validatePdf } from "@/lib/extract-pdf";

// Runs on Node.js, the default runtime in Next 16. Don't add a `runtime`
// export: it's not allowed when cacheComponents is on.

const MAX_JOB_DESCRIPTION_CHARS = 10_000;

/**
 * POST /api/analyze
 * Body: multipart form data with
 *   - resume: the PDF file (required)
 *   - jobDescription: plain text (optional)
 *
 * Step 2: returns the extracted text so we can check parsing works.
 * Step 3 will send this text to Groq and return the analysis instead.
 */
export async function POST(request: Request) {
  try {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ResumeError("Send the resume as multipart form data.");
    }

    const resume = formData.get("resume");
    if (!(resume instanceof File)) {
      throw new ResumeError("No resume uploaded. Please choose a PDF file.");
    }

    const jobDescriptionField = formData.get("jobDescription");
    const jobDescription =
      typeof jobDescriptionField === "string" ? jobDescriptionField.trim() : "";
    if (jobDescription.length > MAX_JOB_DESCRIPTION_CHARS) {
      throw new ResumeError(
        "The job description is too long. Please keep it under 10,000 characters.",
      );
    }

    validatePdf(resume);
    const { text, pages, truncated } = await extractResumeText(resume);

    return Response.json({
      fileName: resume.name,
      pages,
      characters: text.length,
      truncated,
      hasJobDescription: jobDescription.length > 0,
      text,
    });
  } catch (error) {
    if (error instanceof ResumeError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Unexpected error in /api/analyze:", error);
    return Response.json(
      { error: "Something went wrong on our side. Please try again." },
      { status: 500 },
    );
  }
}

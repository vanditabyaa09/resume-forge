import { extractResumeText, ResumeError, validatePdf } from "@/lib/extract-pdf";
import { analyzeResume, GROQ_MODEL } from "@/lib/groq";

// Runs on Node.js, the default runtime in Next 16. Don't add a `runtime`
// export: it's not allowed when cacheComponents is on.

// ~1,500 tokens. Keeps one request inside Groq's free-tier per-minute limit.
const MAX_JOB_DESCRIPTION_CHARS = 6_000;

/**
 * POST /api/analyze
 * Body: multipart form data with
 *   - resume: the PDF file (required)
 *   - jobDescription: plain text (optional)
 *
 * Returns { analysis, meta } where analysis matches ResumeAnalysis.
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
        "The job description is too long. Please keep it under 6,000 characters.",
      );
    }

    validatePdf(resume);
    const { text, pages, truncated } = await extractResumeText(resume);

    const analysis = await analyzeResume(text, jobDescription);

    return Response.json({
      analysis,
      meta: {
        fileName: resume.name,
        pages,
        truncated,
        hasJobDescription: jobDescription.length > 0,
        model: GROQ_MODEL,
      },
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

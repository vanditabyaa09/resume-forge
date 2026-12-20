import { extractResumeText, ResumeError, validatePdf } from "@/lib/extract-pdf";
import { analyzeResume, assessCandidate, GROQ_MODEL } from "@/lib/groq";
import { readJobDescription } from "@/lib/job-description";
import { checkAnalyzeLimits, getClientIp } from "@/lib/rate-limit";

// Runs on Node.js, the default runtime in Next 16. Don't add a `runtime`
// export: it's not allowed when cacheComponents is on.

/**
 * POST /api/analyze
 * Body: multipart form data with
 *   - resume: the PDF file (required)
 *   - mode: "seeker" (default) or "recruiter"
 *   - jobDescription: pasted text (optional for seeker, required for recruiter)
 *   - jobDescriptionFile: PDF or .txt instead of pasted text
 *
 * Returns { mode: "seeker", analysis, meta } or { mode: "recruiter", assessment, meta }.
 * Returns 429 with a Retry-After header when a rate limit is hit.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request.headers);

  // Turn away rate-limited visitors before doing any work.
  const early = checkAnalyzeLimits(ip);
  if (!early.ok) return tooManyRequests(early.message, early.retryAfterSeconds);

  try {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ResumeError("Send the resume as multipart form data.");
    }

    const mode = formData.get("mode") === "recruiter" ? "recruiter" : "seeker";

    const resume = formData.get("resume");
    if (!(resume instanceof File)) {
      throw new ResumeError("No resume uploaded. Please choose a PDF file.");
    }
    validatePdf(resume);

    const jobDescription = await readJobDescription(formData);
    if (mode === "recruiter" && !jobDescription.text) {
      throw new ResumeError("Add the job description you're hiring for.");
    }

    const { text, pages, truncated } = await extractResumeText(resume);

    const meta = {
      fileName: resume.name,
      pages,
      truncated,
      hasJobDescription: jobDescription.text.length > 0,
      jobDescriptionSource: jobDescription.source,
      jobDescriptionTruncated: jobDescription.truncated,
      model: GROQ_MODEL,
    };

    // Count the request only now, just before the Groq call, so uploads that
    // fail validation don't use up a visitor's allowance.
    const limit = checkAnalyzeLimits(ip, { record: true });
    if (!limit.ok) return tooManyRequests(limit.message, limit.retryAfterSeconds);

    if (mode === "recruiter") {
      const assessment = await assessCandidate(text, jobDescription.text);
      return Response.json({ mode, assessment, meta });
    }

    const analysis = await analyzeResume(text, jobDescription.text);
    return Response.json({ mode, analysis, meta });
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

function tooManyRequests(message: string, retryAfterSeconds: number): Response {
  return Response.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

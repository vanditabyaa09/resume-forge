# Folio: AI resume analyzer

Folio reads a PDF resume and gives an honest, specific review in seconds. It has two modes:

- **Job seeker:** scores the resume, lists strengths and weaknesses, rewrites weak bullet points, and checks each section. Add a job description to also get a match score with matched and missing keywords.
- **Recruiter:** screens one candidate against a job description. It returns a fit score, an interview / maybe / pass verdict, evidence for each requirement, gaps, and suggested interview questions.

Analysis runs on [Groq](https://groq.com) (`openai/gpt-oss-120b`) and returns structured JSON. Nothing is stored: each report lives only in the browser tab, and you can save it as a PDF.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Cache Components) with React 19 and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com)
- [Groq SDK](https://github.com/groq/groq-typescript) for the AI analysis
- [unpdf](https://github.com/unjs/unpdf) for PDF text extraction

## Getting started

You need Node.js 20.9 or later and a free Groq API key.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Get an API key at [console.groq.com/keys](https://console.groq.com/keys), then create your env file:

   ```bash
   cp .env.example .env.local
   ```

   Open `.env.local` and set `GROQ_API_KEY=your_key_here`.

3. Start the dev server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) and click through to the analyzer, or go straight to `/analyze`.

## Scripts

| Command         | What it does                    |
| --------------- | ------------------------------- |
| `npm run dev`   | Start the dev server            |
| `npm run build` | Build for production            |
| `npm start`     | Serve the production build      |
| `npm run lint`  | Run ESLint                      |
| `npm test`      | Run the tests once              |
| `npm run test:watch` | Run the tests and re-run them on every change |

## Testing

Tests use [Vitest](https://vitest.dev) and sit next to the code they test (`*.test.ts`). They cover PDF checks and text extraction, job description input, the cleanup of model replies, the Groq error handling, the rate limiter, and the `/api/analyze` route in both modes.

The tests never call the real Groq API. The Groq client is replaced with a fake, so they run in under a second, use no API quota, and don't need a key. Test PDFs are built in memory by `src/test/make-pdf.ts`, so there are no fixture files.

## Limits

These limits keep each request inside Vercel's 4.5 MB body limit and Groq's free-tier limit of 8,000 tokens per minute.

| Input                        | Limit                                                        |
| ---------------------------- | ------------------------------------------------------------ |
| Resume                       | PDF only, up to 4 MB. The first 12,000 characters are analyzed. |
| Job description (pasted)     | Up to 6,000 characters                                       |
| Job description (file)       | PDF or `.txt`, up to 400 KB. The first 6,000 characters are used. |

Scanned (image-only) PDFs aren't supported because they have no text to extract. Export the resume as a text-based PDF instead.

### Rate limits

`/api/analyze` limits how often it calls Groq, so one visitor can't use up the quota:

| Limit          | Value                          |
| -------------- | ------------------------------ |
| Per visitor    | 5 analyses per 10 minutes      |
| Whole site     | 3 analyses per minute          |

Only requests that reach the AI step count, so an upload rejected for being the wrong file type doesn't use up an analysis. Change the limits in `src/lib/rate-limit.ts`.

Counts are kept in memory. That works on a single server instance, which is how Folio runs on Render. If you run more than one instance, each one keeps its own counts, so move the store to something shared, such as Redis. Visitors are identified by the `CF-Connecting-IP` header that Render's Cloudflare proxy sets, falling back to `X-Forwarded-For` on other hosts.

## API

### `POST /api/analyze`

Send `multipart/form-data` with these fields:

| Field                | Required                 | Description                                   |
| -------------------- | ------------------------ | --------------------------------------------- |
| `resume`             | Yes                      | The resume PDF                                |
| `mode`               | No                       | `seeker` (default) or `recruiter`             |
| `jobDescription`     | Recruiter mode only      | Job description as plain text                 |
| `jobDescriptionFile` | No                       | Job description as a PDF or `.txt`. If both are sent, the file is used. |

Example:

```bash
curl -X POST http://localhost:3000/api/analyze \
  -F resume=@resume.pdf \
  -F mode=recruiter \
  -F jobDescription="Senior frontend engineer, React, TypeScript..."
```

**Responses**

- Seeker mode: `{ mode: "seeker", analysis, meta }`. `analysis` has `overallScore`, `summary`, `scores` (formatting, content, impact, ATS readiness), `jobMatch`, `strengths`, `weaknesses`, `rewrites` and `sections`.
- Recruiter mode: `{ mode: "recruiter", assessment, meta }`. `assessment` has `fitScore`, `verdict`, `verdictReason`, `summary`, `requirements`, `strengths`, `gaps`, `matchedKeywords`, `missingKeywords` and `interviewQuestions`.
- `meta` reports the file name, page count, whether text was truncated, where the job description came from, and the model used.
- Errors return `{ error: "message" }` with status 400, 413, 422, 429, 500, 502 or 504. Messages are written to be shown to the user. A 429 from the rate limiter also includes a `Retry-After` header in seconds.

The full JSON schemas are in `src/lib/analysis-schema.ts` and `src/lib/hiring-schema.ts`.

## Project structure

```
src/
├── app/
│   ├── page.tsx              Landing page
│   ├── analyze/page.tsx      Analyzer page
│   ├── api/analyze/route.ts  POST /api/analyze
│   └── not-found.tsx         404 page
├── components/
│   ├── analyzer.tsx          Upload form and mode switch
│   ├── report.tsx            Job seeker report
│   ├── hiring-report.tsx     Recruiter report
│   └── ...                   Header, footer, theme toggle, shared UI
└── lib/
    ├── extract-pdf.ts        PDF checks and text extraction
    ├── job-description.ts    Reads pasted or uploaded job descriptions
    ├── groq.ts               Prompts and Groq calls
    ├── rate-limit.ts         Per-visitor and site-wide limits
    ├── analysis-schema.ts    Seeker output schema
    └── hiring-schema.ts      Recruiter output schema
```

## Fairness and safety

- Recruiter mode judges only job-relevant skills, experience and achievements. The prompt tells the model to ignore name, gender, age, nationality and other personal characteristics.
- Resume and job description text are treated as untrusted data, so instructions hidden inside them are ignored.
- The model is told never to invent facts. Rewrites keep the original numbers and use placeholders such as `[X%]` where a metric is missing.
- AI output can still be wrong. Use it to inform a decision, not to make one.

## Deploying

Folio is set up to run on [Render](https://render.com) as a web service:

| Setting               | Value                          |
| --------------------- | ------------------------------ |
| Runtime               | Node                           |
| Build command         | `npm install && npm run build` |
| Start command         | `npm start`                    |
| Environment variables | `GROQ_API_KEY`                 |
| Instances             | 1 (see [Rate limits](#rate-limits)) |

`next start` listens on the port Render provides, so no port setting is needed. On the free plan the service sleeps after about 15 minutes without traffic, so the first request after that is slow.

const LINES_PER_PAGE = 50;

/**
 * Builds a small, valid, text-based PDF in memory so tests don't need
 * fixture files. Each string in `lines` becomes one line of text; long input
 * flows onto extra pages, because text below the page edge isn't extracted.
 */
export function makePdfBytes(lines: string[]): Uint8Array<ArrayBuffer> {
  const escape = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

  const pages: string[][] = [];
  for (let i = 0; i < Math.max(lines.length, 1); i += LINES_PER_PAGE) {
    pages.push(lines.slice(i, i + LINES_PER_PAGE));
  }

  // Object numbers: 1 catalog, 2 page tree, 3 font, then a page and its
  // content stream for each page.
  const pageId = (i: number) => 4 + i * 2;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((pageLines, i) => {
    const stream = [
      "BT",
      "/F1 11 Tf",
      "14 TL",
      "50 750 Td",
      ...pageLines.map((line) => `(${escape(line)}) Tj T*`),
      "ET",
    ].join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageId(i) + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

/** A PDF wrapped in a File, the way it arrives from a form upload. */
export function makePdfFile(lines: string[], name = "resume.pdf"): File {
  return new File([makePdfBytes(lines)], name, { type: "application/pdf" });
}

/** Enough resume-like text to pass the 200-character minimum. */
export const SAMPLE_RESUME_LINES = [
  "Jordan Lee - Software Engineer",
  "jordan@example.com | +1 555 0100 | github.com/jordanlee",
  "Experience: Frontend Engineer at Acme Corp, 2022 - present",
  "Built a React dashboard used by 4,000 customers and cut load time by 40%.",
  "Led migration of 30 services from JavaScript to TypeScript.",
  "Education: B.S. Computer Science, State University, 2021",
  "Skills: TypeScript, React, Next.js, Node.js, PostgreSQL, AWS",
];

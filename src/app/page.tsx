export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <span className="mb-4 rounded-full border border-foreground/15 px-3 py-1 text-xs tracking-wide text-foreground/60">
        AI resume analyzer
      </span>
      <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">Folio</h1>
      <p className="mt-4 max-w-md text-lg text-foreground/70">
        Upload your resume, add a job description, and get an honest review in seconds.
      </p>
      <p className="mt-10 text-sm text-foreground/40">Upload coming soon.</p>
    </main>
  );
}

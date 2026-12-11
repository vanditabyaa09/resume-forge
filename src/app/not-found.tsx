import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center px-6 py-24">
      <p className="font-mono text-sm text-accent">404</p>
      <h1 className="mt-3 font-serif text-5xl tracking-tight">This page isn&apos;t here.</h1>
      <p className="mt-4 leading-relaxed text-muted">
        The link may be broken, or the page may have moved.
      </p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/"
          className="rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors hover:bg-subtle"
        >
          Go home
        </Link>
        <Link
          href="/analyze"
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90"
        >
          Analyze a resume
        </Link>
      </div>
    </main>
  );
}

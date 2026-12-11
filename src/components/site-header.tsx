import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";

export function FolioMark({ className = "size-7" }: { className?: string }) {
  return (
    <span
      className={`grid place-items-center rounded-md bg-accent font-serif text-[1.15rem] leading-none text-accent-fg ${className}`}
      aria-hidden
    >
      F
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <FolioMark />
          <span className="font-serif text-2xl leading-none tracking-tight">Folio</span>
          <span className="hidden font-mono text-xs text-muted sm:inline">resume review</span>
        </Link>
        <nav className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/analyze"
            className="rounded-md bg-fg px-4 py-2 text-sm font-medium text-bg transition-opacity hover:opacity-85"
          >
            Analyze
          </Link>
        </nav>
      </div>
    </header>
  );
}

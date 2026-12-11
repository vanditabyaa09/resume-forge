export function SiteFooter() {
  return (
    <footer className="border-t border-line print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-6 text-sm text-muted sm:flex-row">
        <p>
          <span className="font-serif text-base text-fg">Folio</span> · Built by Vanditabyaa
          Dwivedi
        </p>
        <a
          href="https://github.com/vanditabyaa09/resume-forge"
          target="_blank"
          rel="noreferrer"
          className="font-mono text-xs transition-colors hover:text-fg"
        >
          Source on GitHub ↗
        </a>
      </div>
    </footer>
  );
}

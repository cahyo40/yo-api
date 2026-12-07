import { defaultTargetLanguages } from "quicktype-core";
import { BrandLogo } from "@/components/brand-logo";
import { Workspace } from "@/components/workspace";

export default function HomePage() {
  const languageCount = defaultTargetLanguages.length;

  return (
    <div className="min-h-dvh bg-bg text-fg lg:h-dvh lg:overflow-clip">
      <header className="relative flex h-14 items-center justify-between gap-3 border-b border-border bg-surface px-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] sm:px-4">
        <div className="flex items-center gap-2.5">
          <BrandLogo />
          <span className="hidden rounded border border-border bg-bg/70 px-2 py-0.5 font-mono text-[11px] text-muted sm:inline-flex">
            JSON → Models
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-2/80 px-2 py-1 font-mono text-[11px] text-fg/90">
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-accent"
            />
            {languageCount} languages
          </span>
          <span className="hidden rounded border border-border bg-bg/60 px-2 py-1 font-mono text-[11px] text-muted sm:inline-flex">
            No account
          </span>
        </div>
      </header>

      <Workspace />

      <footer className="flex h-8 shrink-0 items-center justify-between gap-2 border-t border-border bg-surface px-3 text-[11px] text-muted sm:px-4">
        <span>
          Built by <span className="font-medium text-fg">YoDev</span>
        </span>
        <span className="font-mono text-[10px] text-muted/80">
          JSON · URL · 27 targets
        </span>
      </footer>
    </div>
  );
}

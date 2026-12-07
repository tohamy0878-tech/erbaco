import { BrandLogoMark, BrandWordmark } from "@/components/layout/brand-logo";

export default function GlobalLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-background erp-surface-mesh">
      {/* Topbar skeleton */}
      <div className="h-16 border-b border-slate-200/80 bg-white/95 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogoMark size="sm" priority />
          <BrandWordmark height={18} width={96} />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-40 rounded-xl bg-slate-100 animate-pulse hidden sm:block" />
          <div className="h-9 w-24 rounded-lg bg-slate-100 animate-pulse" />
          <div className="h-9 w-9 rounded-full bg-slate-200/80 animate-pulse" />
        </div>
      </div>

      {/* Shell skeleton with centered animated orbital brand loader */}
      <div className="flex flex-1">
        <div className="hidden lg:block w-[264px] shrink-0 border-e border-slate-200/80 bg-white/90 p-4 space-y-3">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="h-9 w-full rounded-xl bg-slate-100/90 animate-pulse"
            />
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-7">
          <div className="mx-auto max-w-[1440px] space-y-6">
            <div className="relative flex items-center justify-center h-40 w-full rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 overflow-hidden shadow-lg">
              <div className="pointer-events-none absolute inset-0 erp-hero-grid opacity-40" />
              <div className="relative z-10 flex items-center gap-4">
                <BrandLogoMark size="lg" darkSurface priority />
                <div className="space-y-2">
                  <BrandWordmark pill height={18} width={98} />
                  <div className="h-2.5 w-44 rounded-full bg-white/15 animate-pulse" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 rounded-2xl border border-slate-200/80 bg-white p-5 space-y-3"
                >
                  <div className="h-3 w-28 rounded bg-slate-100 animate-pulse" />
                  <div className="h-7 w-40 rounded bg-slate-200/80 animate-pulse" />
                  <div className="h-3 w-full rounded bg-slate-100 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

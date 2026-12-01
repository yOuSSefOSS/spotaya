export default function LocaleLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-8 animate-pulse">
      <div className="space-y-3 max-w-xl">
        <div className="h-4 w-28 rounded-full bg-canvas-deep" />
        <div className="h-10 w-3/4 rounded-2xl bg-canvas-deep" />
        <div className="h-5 w-1/2 rounded-xl bg-canvas-deep" />
      </div>

      <div className="grid gap-5 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="surface-card rounded-3xl overflow-hidden">
            <div className="aspect-[4/3] bg-canvas-deep" />
            <div className="p-5 space-y-3">
              <div className="h-5 w-2/3 rounded-lg bg-canvas-deep" />
              <div className="h-4 w-full rounded-lg bg-canvas-deep" />
              <div className="h-11 w-full rounded-full bg-canvas-deep mt-4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

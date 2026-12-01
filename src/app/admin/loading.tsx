export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 w-52 rounded-xl bg-canvas-deep" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface-card rounded-3xl p-5 space-y-2.5">
            <div className="h-3 w-24 rounded bg-canvas-deep" />
            <div className="h-8 w-20 rounded-lg bg-canvas-deep" />
          </div>
        ))}
      </div>
      <div className="surface-card rounded-3xl h-64 bg-canvas-deep/50" />
    </div>
  );
}

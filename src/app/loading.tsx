export default function Loading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="space-y-6 animate-pulse motion-reduce:animate-none"
    >
      <span className="sr-only">Loading...</span>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div
            className="h-8 w-52 rounded-xl"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
          <div
            className="h-4 w-72 max-w-full rounded-lg"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        </div>
        <div
          className="h-10 w-32 rounded-xl"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="fintech-hero p-6 lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <div className="space-y-3">
              <div
                className="h-3.5 w-32 rounded"
                style={{ backgroundColor: "var(--bg-subtle)" }}
              />
              <div
                className="h-11 w-56 rounded-xl"
                style={{ backgroundColor: "var(--bg-subtle)" }}
              />
            </div>
            <div
              className="h-24 w-24 rounded-full"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            />
          </div>
          <div
            className="h-2.5 w-full rounded-full"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        </div>
        <div className="ledger-sheet p-6 lg:col-span-5 space-y-4">
          <div
            className="h-4 w-36 rounded"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
          <div
            className="h-9 w-40 rounded-xl"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
          <div
            className="h-3 w-full rounded-full"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        </div>
      </div>

      <div className="ledger-sheet p-5 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-14 w-full rounded-xl"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        ))}
      </div>
    </div>
  );
}

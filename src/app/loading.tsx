export default function Loading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div
            className="h-8 w-52 rounded-md"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
          <div
            className="h-4 w-72 max-w-full rounded"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        </div>
        <div
          className="h-10 w-28 rounded-md"
          style={{ backgroundColor: "var(--bg-subtle)" }}
        />
      </div>

      <div className="ledger-sheet p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <div
              className="h-3.5 w-32 rounded"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            />
            <div
              className="h-10 w-48 rounded-md"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            />
            <div
              className="h-2 w-full rounded-full"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <div
                  className="h-3.5 w-24 rounded"
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                />
                <div
                  className="h-7 w-28 rounded-md"
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="ledger-sheet p-5 space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-12 w-full rounded-md"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          />
        ))}
      </div>
    </div>
  );
}

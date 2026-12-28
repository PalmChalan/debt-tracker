"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { getDictionary } from "@/lib/i18n";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const lang =
    typeof document !== "undefined" && document.documentElement.lang === "th"
      ? "th"
      : "en";
  const t = getDictionary(lang);

  return (
    <div className="ledger-sheet mx-auto max-w-lg p-8 text-center space-y-4">
      <div
        className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg"
        style={{
          backgroundColor: "var(--danger-soft)",
          color: "var(--danger)",
        }}
      >
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="font-editorial text-xl font-semibold">
        {t.common.errorTitle}
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        {t.common.errorBody}
      </p>
      <div className="pt-2">
        <button type="button" onClick={reset} className="btn-primary">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t.common.tryAgain}
        </button>
      </div>
    </div>
  );
}

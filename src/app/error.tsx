"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import type { Language } from "@/db/schema";
import { getDictionary } from "@/lib/i18n";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [lang, setLang] = useState<Language>("en");

  useEffect(() => {
    console.error(error);
    if (document.documentElement.lang === "th") {
      setLang("th");
    }
  }, [error]);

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
      <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
        <button type="button" onClick={reset} className="btn-primary">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t.common.tryAgain}
        </button>
        <Link href="/" className="btn-secondary no-underline">
          <Home className="h-4 w-4" aria-hidden="true" />
          {t.nav.dashboard}
        </Link>
      </div>
    </div>
  );
}

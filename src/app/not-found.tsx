import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSettings } from "@/lib/data/queries";
import { getDictionary } from "@/lib/i18n";

export default async function NotFound() {
  const settings = await getSettings();
  const t = getDictionary(settings.language);

  return (
    <div className="ledger-sheet mx-auto max-w-lg p-8 text-center space-y-4">
      <div className="text-sm font-semibold tabular-nums text-[var(--text-muted)]">
        404
      </div>
      <h1 className="font-editorial text-xl font-semibold">
        {t.common.notFoundTitle}
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        {t.common.notFoundBody}
      </p>
      <div className="pt-2">
        <Link href="/debts" className="btn-primary no-underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.common.backToDebts}
        </Link>
      </div>
    </div>
  );
}

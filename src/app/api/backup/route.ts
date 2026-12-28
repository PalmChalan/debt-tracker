import { NextResponse } from "next/server";
import { getAppData } from "@/lib/data/queries";
import { getTodayIso } from "@/lib/finance/money";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getAppData();
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      language: data.settings.language,
      currencyCode: data.settings.currencyCode,
      theme: data.settings.theme,
    },
    members: data.members.map((m) => ({
      ...m,
      createdAt: m.createdAt.getTime(),
    })),
    debts: data.debts.map((d) => ({
      ...d,
      paidOffAt: d.paidOffAt ? d.paidOffAt.getTime() : null,
      createdAt: d.createdAt.getTime(),
      updatedAt: d.updatedAt.getTime(),
    })),
    payments: data.payments.map((p) => ({
      ...p,
      createdAt: p.createdAt.getTime(),
    })),
    adjustments: data.adjustments.map((a) => ({
      ...a,
      createdAt: a.createdAt.getTime(),
    })),
  };

  const filename = `family-debt-backup-${getTodayIso()}.json`;
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

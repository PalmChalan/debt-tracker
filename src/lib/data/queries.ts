import { desc, eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import {
  appSettings,
  balanceAdjustments,
  debts,
  familyMembers,
  payments,
  type AppSettingsRow,
  type BalanceAdjustmentRow,
  type DebtRow,
  type FamilyMemberRow,
  type PaymentRow,
} from "@/db/schema";

export interface AppBootstrapData {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
  debts: DebtRow[];
  payments: PaymentRow[];
  adjustments: BalanceAdjustmentRow[];
}

export async function getSettings(): Promise<AppSettingsRow> {
  await ensureDbReady();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, 1))
    .limit(1);
  return (
    rows[0] ?? {
      id: 1,
      language: "en",
      currencyCode: "THB",
      theme: "light",
    }
  );
}

export async function getAppData(): Promise<AppBootstrapData> {
  await ensureDbReady();

  const [settingsRows, memberRows, debtRows, paymentRows, adjustmentRows] =
    await Promise.all([
      db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
      db.select().from(familyMembers).orderBy(familyMembers.createdAt),
      db.select().from(debts).orderBy(desc(debts.createdAt)),
      db
        .select()
        .from(payments)
        .orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
      db
        .select()
        .from(balanceAdjustments)
        .orderBy(
          desc(balanceAdjustments.adjustmentDate),
          desc(balanceAdjustments.createdAt)
        ),
    ]);

  return {
    settings: settingsRows[0] ?? {
      id: 1,
      language: "en",
      currencyCode: "THB",
      theme: "light",
    },
    members: memberRows,
    debts: debtRows,
    payments: paymentRows,
    adjustments: adjustmentRows,
  };
}

export async function getDebtDetailData(debtId: string) {
  await ensureDbReady();

  const [settingsRows, memberRows, debtRows, paymentRows, adjustmentRows] =
    await Promise.all([
      db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1),
      db.select().from(familyMembers).orderBy(familyMembers.createdAt),
      db.select().from(debts).where(eq(debts.id, debtId)).limit(1),
      db
        .select()
        .from(payments)
        .where(eq(payments.debtId, debtId))
        .orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
      db
        .select()
        .from(balanceAdjustments)
        .where(eq(balanceAdjustments.debtId, debtId))
        .orderBy(
          desc(balanceAdjustments.adjustmentDate),
          desc(balanceAdjustments.createdAt)
        ),
    ]);

  const debt = debtRows[0] ?? null;
  if (!debt) return null;

  return {
    settings: settingsRows[0] ?? {
      id: 1,
      language: "en",
      currencyCode: "THB",
      theme: "light",
    },
    members: memberRows,
    debt,
    payments: paymentRows,
    adjustments: adjustmentRows,
  };
}

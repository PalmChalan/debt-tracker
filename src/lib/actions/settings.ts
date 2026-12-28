"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import {
  appSettings,
  balanceAdjustments,
  DEBT_CATEGORIES,
  DEBT_STATUSES,
  DEBT_TYPES,
  debts,
  familyMembers,
  LANGUAGES,
  MINIMUM_PAYMENT_TYPES,
  PAYMENT_KINDS,
  payments,
  THEMES,
} from "@/db/schema";

const updateSettingsSchema = z.object({
  language: z.enum(LANGUAGES).optional(),
  currencyCode: z.string().min(3).max(5).optional(),
  theme: z.enum(THEMES).optional(),
});

export async function updateSettingsAction(
  raw: z.infer<typeof updateSettingsSchema>
) {
  await ensureDbReady();
  const parsed = updateSettingsSchema.parse(raw);

  const patch: Partial<typeof appSettings.$inferInsert> = {};
  if (parsed.language !== undefined) patch.language = parsed.language;
  if (parsed.currencyCode !== undefined)
    patch.currencyCode = parsed.currencyCode;
  if (parsed.theme !== undefined) patch.theme = parsed.theme;

  if (Object.keys(patch).length > 0) {
    await db.update(appSettings).set(patch).where(eq(appSettings.id, 1));
  }

  revalidatePath("/", "layout");
  return { ok: true as const };
}

const memberSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z.string().trim().min(1).max(30).default("emerald"),
});

export async function createMemberAction(raw: z.infer<typeof memberSchema>) {
  await ensureDbReady();
  const parsed = memberSchema.parse(raw);
  const id = crypto.randomUUID();
  await db.insert(familyMembers).values({
    id,
    name: parsed.name,
    color: parsed.color,
    createdAt: new Date(),
  });
  revalidatePath("/", "layout");
  return { ok: true as const, id };
}

export async function updateMemberAction(
  id: string,
  raw: z.infer<typeof memberSchema>
) {
  await ensureDbReady();
  const parsed = memberSchema.parse(raw);
  await db
    .update(familyMembers)
    .set({ name: parsed.name, color: parsed.color })
    .where(eq(familyMembers.id, id));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function deleteMemberAction(id: string) {
  await ensureDbReady();
  await db.delete(familyMembers).where(eq(familyMembers.id, id));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

const backupSchema = z.object({
  version: z.number().int().min(1),
  exportedAt: z.string().optional(),
  settings: z
    .object({
      language: z.enum(LANGUAGES).default("en"),
      currencyCode: z.string().min(3).max(5).default("THB"),
      theme: z.enum(THEMES).default("light"),
    })
    .optional(),
  members: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.string().default("emerald"),
      createdAt: z.union([z.number(), z.string()]).optional(),
    })
  ),
  debts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      category: z.enum(DEBT_CATEGORIES).default("other"),
      debtType: z.enum(DEBT_TYPES).default("reducing_balance"),
      ownerId: z.string().nullable().optional(),
      lender: z.string().nullable().optional(),
      originalBalance: z.number().int().min(0),
      currentBalance: z.number().int().min(0),
      annualInterestRate: z.number().min(0),
      minimumPaymentType: z.enum(MINIMUM_PAYMENT_TYPES).default("fixed"),
      minimumPaymentAmount: z.number().int().min(0),
      minimumPaymentPercent: z.number().nullable().optional(),
      totalInstallments: z.number().int().nullable().optional(),
      dueDay: z.number().int().nullable().optional(),
      startDate: z.string().nullable().optional(),
      status: z.enum(DEBT_STATUSES).default("active"),
      paidOffAt: z.union([z.number(), z.string()]).nullable().optional(),
      notes: z.string().nullable().optional(),
      createdAt: z.union([z.number(), z.string()]).optional(),
      updatedAt: z.union([z.number(), z.string()]).optional(),
    })
  ),
  payments: z
    .array(
      z.object({
        id: z.string(),
        debtId: z.string(),
        paymentKind: z.enum(PAYMENT_KINDS).default("regular"),
        paymentDate: z.string(),
        billingMonth: z.string(),
        totalPaid: z.number().int(),
        interestPortion: z.number().int(),
        principalPortion: z.number().int(),
        extraPrincipal: z.number().int().default(0),
        balanceAfter: z.number().int(),
        note: z.string().nullable().optional(),
        createdAt: z.union([z.number(), z.string()]).optional(),
      })
    )
    .default([]),
  adjustments: z
    .array(
      z.object({
        id: z.string(),
        debtId: z.string(),
        adjustmentDate: z.string(),
        deltaAmount: z.number().int(),
        balanceAfter: z.number().int(),
        reason: z.string(),
        createdAt: z.union([z.number(), z.string()]).optional(),
      })
    )
    .default([]),
});

function toDate(val: number | string | null | undefined, fallback = new Date()): Date {
  if (val === null || val === undefined) return fallback;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

export async function importBackupAction(rawJson: unknown) {
  await ensureDbReady();
  const parsed = backupSchema.parse(rawJson);

  // Clear existing tables in FK-safe order
  await db.delete(balanceAdjustments);
  await db.delete(payments);
  await db.delete(debts);
  await db.delete(familyMembers);

  if (parsed.settings) {
    await db
      .update(appSettings)
      .set({
        language: parsed.settings.language,
        currencyCode: parsed.settings.currencyCode,
        theme: parsed.settings.theme,
      })
      .where(eq(appSettings.id, 1));
  }

  for (const m of parsed.members) {
    await db.insert(familyMembers).values({
      id: m.id,
      name: m.name,
      color: m.color,
      createdAt: toDate(m.createdAt),
    });
  }

  const validMemberIds = new Set(parsed.members.map((m) => m.id));
  for (const d of parsed.debts) {
    await db.insert(debts).values({
      id: d.id,
      name: d.name,
      category: d.category,
      debtType: d.debtType,
      ownerId: d.ownerId && validMemberIds.has(d.ownerId) ? d.ownerId : null,
      lender: d.lender ?? null,
      originalBalance: d.originalBalance,
      currentBalance: d.currentBalance,
      annualInterestRate: d.annualInterestRate,
      minimumPaymentType: d.minimumPaymentType,
      minimumPaymentAmount: d.minimumPaymentAmount,
      minimumPaymentPercent: d.minimumPaymentPercent ?? null,
      totalInstallments: d.totalInstallments ?? null,
      dueDay: d.dueDay ?? null,
      startDate: d.startDate ?? null,
      status: d.status,
      paidOffAt: d.paidOffAt ? toDate(d.paidOffAt) : null,
      notes: d.notes ?? null,
      createdAt: toDate(d.createdAt),
      updatedAt: toDate(d.updatedAt),
    });
  }

  const validDebtIds = new Set(parsed.debts.map((d) => d.id));
  for (const p of parsed.payments) {
    if (!validDebtIds.has(p.debtId)) continue;
    await db.insert(payments).values({
      id: p.id,
      debtId: p.debtId,
      paymentKind: p.paymentKind,
      paymentDate: p.paymentDate,
      billingMonth: p.billingMonth,
      totalPaid: p.totalPaid,
      interestPortion: p.interestPortion,
      principalPortion: p.principalPortion,
      extraPrincipal: p.extraPrincipal,
      balanceAfter: p.balanceAfter,
      note: p.note ?? null,
      createdAt: toDate(p.createdAt),
    });
  }

  for (const a of parsed.adjustments) {
    if (!validDebtIds.has(a.debtId)) continue;
    await db.insert(balanceAdjustments).values({
      id: a.id,
      debtId: a.debtId,
      adjustmentDate: a.adjustmentDate,
      deltaAmount: a.deltaAmount,
      balanceAfter: a.balanceAfter,
      reason: a.reason,
      createdAt: toDate(a.createdAt),
    });
  }

  revalidatePath("/", "layout");
  return {
    ok: true as const,
    counts: {
      members: parsed.members.length,
      debts: parsed.debts.length,
      payments: parsed.payments.length,
      adjustments: parsed.adjustments.length,
    },
  };
}

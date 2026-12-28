"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, ensureDbReady } from "@/db";
import {
  balanceAdjustments,
  DEBT_CATEGORIES,
  DEBT_TYPES,
  debts,
  MINIMUM_PAYMENT_TYPES,
  PAYMENT_KINDS,
  payments,
} from "@/db/schema";
import { computePaymentSplit } from "@/lib/finance/engine";

const debtInputSchema = z.object({
  name: z.string().trim().min(1, "Debt name is required").max(120),
  category: z.enum(DEBT_CATEGORIES),
  debtType: z.enum(DEBT_TYPES),
  ownerId: z.string().nullable().optional(),
  lender: z.string().trim().max(120).nullable().optional(),
  originalBalance: z.number().int().min(0),
  currentBalance: z.number().int().min(0),
  annualInterestRate: z.number().min(0).max(200),
  minimumPaymentType: z.enum(MINIMUM_PAYMENT_TYPES),
  minimumPaymentAmount: z.number().int().min(0),
  minimumPaymentPercent: z.number().min(0).max(100).nullable().optional(),
  totalInstallments: z.number().int().min(1).max(600).nullable().optional(),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  startDate: z.string().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type DebtFormInput = z.infer<typeof debtInputSchema>;

function revalidateAllDebtViews(debtId?: string) {
  revalidatePath("/");
  revalidatePath("/debts");
  revalidatePath("/planner");
  if (debtId) {
    revalidatePath(`/debts/${debtId}`);
  }
}

export async function createDebtAction(raw: DebtFormInput) {
  await ensureDbReady();
  const parsed = debtInputSchema.parse(raw);
  const now = new Date();
  const id = crypto.randomUUID();
  const status = parsed.currentBalance === 0 ? "paid_off" : "active";

  const normalizedOriginal = Math.max(
    parsed.originalBalance,
    parsed.currentBalance
  );

  await db.insert(debts).values({
    id,
    name: parsed.name,
    category: parsed.category,
    debtType: parsed.debtType,
    ownerId: parsed.ownerId || null,
    lender: parsed.lender || null,
    originalBalance: normalizedOriginal,
    currentBalance: parsed.currentBalance,
    annualInterestRate:
      parsed.debtType === "fixed_zero" ? 0 : parsed.annualInterestRate,
    minimumPaymentType:
      parsed.debtType === "credit_card" ? parsed.minimumPaymentType : "fixed",
    minimumPaymentAmount: parsed.minimumPaymentAmount,
    minimumPaymentPercent:
      parsed.debtType === "credit_card" &&
      parsed.minimumPaymentType === "percent_of_balance"
        ? (parsed.minimumPaymentPercent ?? 5)
        : null,
    totalInstallments: parsed.totalInstallments ?? null,
    dueDay: parsed.dueDay ?? null,
    startDate: parsed.startDate || null,
    status,
    paidOffAt: status === "paid_off" ? now : null,
    notes: parsed.notes || null,
    createdAt: now,
    updatedAt: now,
  });

  revalidateAllDebtViews(id);
  return { ok: true as const, id };
}

export async function updateDebtAction(id: string, raw: DebtFormInput) {
  await ensureDbReady();
  const parsed = debtInputSchema.parse(raw);
  const now = new Date();
  const status = parsed.currentBalance === 0 ? "paid_off" : "active";

  await db
    .update(debts)
    .set({
      name: parsed.name,
      category: parsed.category,
      debtType: parsed.debtType,
      ownerId: parsed.ownerId || null,
      lender: parsed.lender || null,
      originalBalance: Math.max(parsed.originalBalance, parsed.currentBalance),
      currentBalance: parsed.currentBalance,
      annualInterestRate:
        parsed.debtType === "fixed_zero" ? 0 : parsed.annualInterestRate,
      minimumPaymentType:
        parsed.debtType === "credit_card" ? parsed.minimumPaymentType : "fixed",
      minimumPaymentAmount: parsed.minimumPaymentAmount,
      minimumPaymentPercent:
        parsed.debtType === "credit_card" &&
        parsed.minimumPaymentType === "percent_of_balance"
          ? (parsed.minimumPaymentPercent ?? 5)
          : null,
      totalInstallments: parsed.totalInstallments ?? null,
      dueDay: parsed.dueDay ?? null,
      startDate: parsed.startDate || null,
      status,
      paidOffAt: status === "paid_off" ? now : null,
      notes: parsed.notes || null,
      updatedAt: now,
    })
    .where(eq(debts.id, id));

  revalidateAllDebtViews(id);
  return { ok: true as const };
}

export async function markDebtStatusAction(
  id: string,
  status: "active" | "paid_off"
) {
  await ensureDbReady();
  const now = new Date();
  const existing = await db
    .select()
    .from(debts)
    .where(eq(debts.id, id))
    .limit(1);
  if (!existing[0]) {
    throw new Error("Debt not found");
  }

  await db
    .update(debts)
    .set({
      status,
      currentBalance:
        status === "paid_off" ? 0 : existing[0].currentBalance,
      paidOffAt: status === "paid_off" ? now : null,
      updatedAt: now,
    })
    .where(eq(debts.id, id));

  revalidateAllDebtViews(id);
  return { ok: true as const };
}

export async function deleteDebtAction(id: string) {
  await ensureDbReady();
  await db.delete(debts).where(eq(debts.id, id));
  revalidateAllDebtViews(id);
  return { ok: true as const };
}

const logPaymentSchema = z.object({
  debtId: z.string().min(1),
  paymentKind: z.enum(PAYMENT_KINDS),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  totalPaid: z.number().int().min(1),
  customInterestPortion: z.number().int().min(0).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export type LogPaymentInput = z.infer<typeof logPaymentSchema>;

export async function logPaymentAction(raw: LogPaymentInput) {
  await ensureDbReady();
  const parsed = logPaymentSchema.parse(raw);

  const existingRows = await db
    .select()
    .from(debts)
    .where(eq(debts.id, parsed.debtId))
    .limit(1);
  const debt = existingRows[0];
  if (!debt) {
    throw new Error("Debt not found");
  }

  const split = computePaymentSplit(
    debt,
    parsed.totalPaid,
    parsed.paymentKind,
    parsed.customInterestPortion ?? undefined
  );

  const now = new Date();
  const paymentId = crypto.randomUUID();

  await db.insert(payments).values({
    id: paymentId,
    debtId: debt.id,
    paymentKind: parsed.paymentKind,
    paymentDate: parsed.paymentDate,
    billingMonth: parsed.billingMonth,
    totalPaid: split.totalPaid,
    interestPortion: split.interestPortion,
    principalPortion: split.principalPortion,
    extraPrincipal: split.extraPrincipal,
    balanceAfter: split.balanceAfter,
    note: parsed.note || null,
    createdAt: now,
  });

  const nextStatus = split.balanceAfter === 0 ? "paid_off" : "active";
  await db
    .update(debts)
    .set({
      currentBalance: split.balanceAfter,
      status: nextStatus,
      paidOffAt: nextStatus === "paid_off" ? now : null,
      updatedAt: now,
    })
    .where(eq(debts.id, debt.id));

  revalidateAllDebtViews(debt.id);
  return {
    ok: true as const,
    paymentId,
    balanceAfter: split.balanceAfter,
    paidOff: nextStatus === "paid_off",
  };
}

export async function deletePaymentAction(paymentId: string) {
  await ensureDbReady();
  const payRows = await db
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .limit(1);
  const pay = payRows[0];
  if (!pay) {
    throw new Error("Payment not found");
  }

  const debtRows = await db
    .select()
    .from(debts)
    .where(eq(debts.id, pay.debtId))
    .limit(1);
  const debt = debtRows[0];

  await db.delete(payments).where(eq(payments.id, paymentId));

  if (debt) {
    const restoredPrincipal = pay.principalPortion + pay.extraPrincipal;
    const restoredBalance = Math.max(0, debt.currentBalance + restoredPrincipal);
    await db
      .update(debts)
      .set({
        currentBalance: restoredBalance,
        status: restoredBalance > 0 ? "active" : "paid_off",
        paidOffAt: restoredBalance > 0 ? null : debt.paidOffAt,
        updatedAt: new Date(),
      })
      .where(eq(debts.id, debt.id));
    revalidateAllDebtViews(debt.id);
  } else {
    revalidateAllDebtViews();
  }

  return { ok: true as const };
}

const adjustBalanceSchema = z.object({
  debtId: z.string().min(1),
  adjustmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  deltaAmount: z.number().int().refine((v) => v !== 0, "Amount cannot be 0"),
  reason: z.string().trim().min(1).max(300),
});

export type AdjustBalanceInput = z.infer<typeof adjustBalanceSchema>;

export async function addBalanceAdjustmentAction(raw: AdjustBalanceInput) {
  await ensureDbReady();
  const parsed = adjustBalanceSchema.parse(raw);

  const debtRows = await db
    .select()
    .from(debts)
    .where(eq(debts.id, parsed.debtId))
    .limit(1);
  const debt = debtRows[0];
  if (!debt) {
    throw new Error("Debt not found");
  }

  const nextBalance = Math.max(0, debt.currentBalance + parsed.deltaAmount);
  const now = new Date();
  const id = crypto.randomUUID();

  await db.insert(balanceAdjustments).values({
    id,
    debtId: debt.id,
    adjustmentDate: parsed.adjustmentDate,
    deltaAmount: parsed.deltaAmount,
    balanceAfter: nextBalance,
    reason: parsed.reason,
    createdAt: now,
  });

  await db
    .update(debts)
    .set({
      currentBalance: nextBalance,
      originalBalance: Math.max(debt.originalBalance, nextBalance),
      status: nextBalance === 0 ? "paid_off" : "active",
      paidOffAt: nextBalance === 0 ? now : null,
      updatedAt: now,
    })
    .where(eq(debts.id, debt.id));

  revalidateAllDebtViews(debt.id);
  return { ok: true as const, id, balanceAfter: nextBalance };
}

export async function deleteBalanceAdjustmentAction(adjustmentId: string) {
  await ensureDbReady();
  const rows = await db
    .select()
    .from(balanceAdjustments)
    .where(eq(balanceAdjustments.id, adjustmentId))
    .limit(1);
  const adj = rows[0];
  if (!adj) {
    throw new Error("Adjustment not found");
  }

  const debtRows = await db
    .select()
    .from(debts)
    .where(eq(debts.id, adj.debtId))
    .limit(1);
  const debt = debtRows[0];

  await db
    .delete(balanceAdjustments)
    .where(eq(balanceAdjustments.id, adjustmentId));

  if (debt) {
    const reverted = Math.max(0, debt.currentBalance - adj.deltaAmount);
    await db
      .update(debts)
      .set({
        currentBalance: reverted,
        status: reverted === 0 ? "paid_off" : "active",
        paidOffAt: reverted === 0 ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(debts.id, debt.id));
    revalidateAllDebtViews(debt.id);
  } else {
    revalidateAllDebtViews();
  }

  return { ok: true as const };
}

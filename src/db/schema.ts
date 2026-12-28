import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const DEBT_CATEGORIES = [
  "mortgage",
  "overdraft",
  "credit_card",
  "personal_loan",
  "auto",
  "installment_0pct",
  "informal",
  "other",
] as const;

export type DebtCategory = (typeof DEBT_CATEGORIES)[number];

export const DEBT_TYPES = [
  "reducing_balance",
  "credit_card",
  "interest_only",
  "fixed_zero",
] as const;

export type DebtType = (typeof DEBT_TYPES)[number];

export const MINIMUM_PAYMENT_TYPES = ["fixed", "percent_of_balance"] as const;
export type MinimumPaymentType = (typeof MINIMUM_PAYMENT_TYPES)[number];

export const DEBT_STATUSES = ["active", "paid_off"] as const;
export type DebtStatus = (typeof DEBT_STATUSES)[number];

export const PAYMENT_KINDS = ["regular", "extra_lump_sum"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const LANGUAGES = ["en", "th"] as const;
export type Language = (typeof LANGUAGES)[number];

export const THEMES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEMES)[number];

export const familyMembers = sqliteTable("family_members", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull().default("emerald"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const debts = sqliteTable("debts", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").$type<DebtCategory>().notNull().default("other"),
  debtType: text("debt_type")
    .$type<DebtType>()
    .notNull()
    .default("reducing_balance"),
  ownerId: text("owner_id").references(() => familyMembers.id, {
    onDelete: "set null",
  }),
  lender: text("lender"),
  /** Stored in minor units (e.g., satang/cents: 100 = 1.00) */
  originalBalance: integer("original_balance").notNull(),
  /** Stored in minor units */
  currentBalance: integer("current_balance").notNull(),
  /** Annual Percentage Rate, e.g., 6.5 means 6.5% */
  annualInterestRate: real("annual_interest_rate").notNull().default(0),
  minimumPaymentType: text("minimum_payment_type")
    .$type<MinimumPaymentType>()
    .notNull()
    .default("fixed"),
  /** Fixed monthly minimum OR floor minimum for percent_of_balance cards (minor units) */
  minimumPaymentAmount: integer("minimum_payment_amount").notNull(),
  /** Percentage of balance for credit cards, e.g., 5 or 8 */
  minimumPaymentPercent: real("minimum_payment_percent"),
  /** Optional total installment count (useful for 0% or fixed-term plans) */
  totalInstallments: integer("total_installments"),
  /** Day of month due: 1-31 */
  dueDay: integer("due_day"),
  startDate: text("start_date"),
  status: text("status").$type<DebtStatus>().notNull().default("active"),
  paidOffAt: integer("paid_off_at", { mode: "timestamp_ms" }),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  debtId: text("debt_id")
    .notNull()
    .references(() => debts.id, { onDelete: "cascade" }),
  paymentKind: text("payment_kind")
    .$type<PaymentKind>()
    .notNull()
    .default("regular"),
  paymentDate: text("payment_date").notNull(), // YYYY-MM-DD
  billingMonth: text("billing_month").notNull(), // YYYY-MM
  /** All monetary values stored in minor units */
  totalPaid: integer("total_paid").notNull(),
  interestPortion: integer("interest_portion").notNull(),
  principalPortion: integer("principal_portion").notNull(),
  extraPrincipal: integer("extra_principal").notNull().default(0),
  balanceAfter: integer("balance_after").notNull(),
  note: text("note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const balanceAdjustments = sqliteTable("balance_adjustments", {
  id: text("id").primaryKey(),
  debtId: text("debt_id")
    .notNull()
    .references(() => debts.id, { onDelete: "cascade" }),
  adjustmentDate: text("adjustment_date").notNull(), // YYYY-MM-DD
  /** Positive increases debt (new charge/fee), negative decreases debt (rebate/correction) */
  deltaAmount: integer("delta_amount").notNull(),
  balanceAfter: integer("balance_after").notNull(),
  reason: text("reason").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  id: integer("id").primaryKey(),
  language: text("language").$type<Language>().notNull().default("en"),
  currencyCode: text("currency_code").notNull().default("THB"),
  theme: text("theme").$type<ThemeMode>().notNull().default("light"),
});

export type FamilyMemberRow = typeof familyMembers.$inferSelect;
export type DebtRow = typeof debts.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type BalanceAdjustmentRow = typeof balanceAdjustments.$inferSelect;
export type AppSettingsRow = typeof appSettings.$inferSelect;

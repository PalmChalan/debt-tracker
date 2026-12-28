"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  Calculator,
  ChevronDown,
  ChevronUp,
  Edit3,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type {
  AppSettingsRow,
  BalanceAdjustmentRow,
  DebtRow,
  FamilyMemberRow,
  PaymentRow,
} from "@/db/schema";
import { ActionMenu } from "@/components/ActionMenu";
import { AdjustBalanceModal } from "@/components/AdjustBalanceModal";
import { DebtFormModal } from "@/components/DebtFormModal";
import { LogPaymentModal } from "@/components/LogPaymentModal";
import { MemberBadge } from "@/components/MemberBadge";
import { ConfirmDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";
import {
  deleteBalanceAdjustmentAction,
  deleteDebtAction,
  deletePaymentAction,
} from "@/lib/actions/debts";
import {
  computeMonthlyInterest,
  computeRequiredMinimum,
  simulateSingleDebtExcess,
} from "@/lib/finance/engine";
import {
  formatIsoDate,
  formatMoney,
  formatMonthLabel,
  getCurrencyConfig,
  parseMoneyInput,
  toMinorUnits,
} from "@/lib/finance/money";
import { formatDurationMonths, getDictionary } from "@/lib/i18n";

export function DebtDetailClient({
  settings,
  members,
  debt,
  payments,
  adjustments,
}: {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
  debt: DebtRow;
  payments: PaymentRow[];
  adjustments: BalanceAdjustmentRow[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [editOpen, setEditOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [undoPaymentId, setUndoPaymentId] = useState<string | null>(null);
  const [undoAdjustmentId, setUndoAdjustmentId] = useState<string | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);
  const [simExpanded, setSimExpanded] = useState(
    debt.debtType === "interest_only"
  );

  const [payModal, setPayModal] = useState<{
    open: boolean;
    kind: "regular" | "extra_lump_sum";
    prefilledExtraMinor: number;
  }>({ open: false, kind: "regular", prefilledExtraMinor: 0 });

  // Excess Payment Simulator state
  const [oneTimeExtraInput, setOneTimeExtraInput] = useState("");
  const [recurringExtraInput, setRecurringExtraInput] = useState("");
  const [showSimSchedule, setShowSimSchedule] = useState(false);
  const [scheduleTab, setScheduleTab] = useState<
    "projected" | "history" | "adjustments"
  >("projected");

  const oneTimeId = useId();
  const recurringId = useId();
  const projectedTabId = useId();
  const historyTabId = useId();
  const adjustmentsTabId = useId();
  const schedulePanelId = useId();

  const lang = settings.language;
  const currency = settings.currencyCode;
  const currencyCfg = getCurrencyConfig(currency);
  const t = getDictionary(lang);
  const dd = t.debtDetail;

  const owner = members.find((m) => m.id === debt.ownerId) ?? null;
  const reqMin = computeRequiredMinimum(debt);

  const oneTimeExtraMinor = parseMoneyInput(oneTimeExtraInput);
  const recurringExtraMinor = parseMoneyInput(recurringExtraInput);
  const hasSimulationInput = oneTimeExtraMinor > 0 || recurringExtraMinor > 0;

  const regularPaymentsCount = payments.filter(
    (p) => p.paymentKind === "regular"
  ).length;

  const sim = useMemo(() => {
    return simulateSingleDebtExcess(debt, {
      oneTimeExtraMinor,
      recurringMonthlyExtraMinor: recurringExtraMinor,
      startInstallmentNumber: regularPaymentsCount + 1,
    });
  }, [debt, oneTimeExtraMinor, recurringExtraMinor, regularPaymentsCount]);

  const activeRows =
    (showSimSchedule && hasSimulationInput) ||
    (debt.debtType === "interest_only" && recurringExtraMinor > 0)
      ? sim.simulated.rows
      : sim.baseline.rows;

  const visibleRows = showAllRows ? activeRows : activeRows.slice(0, 12);

  const paidPct =
    debt.originalBalance > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((debt.originalBalance - debt.currentBalance) /
                debt.originalBalance) *
                100
            )
          )
        )
      : 0;

  // Permanent monthly interest relief per 10,000 THB (or 1,000 USD) for Interest-Only OD
  const odUnitMajor = currency === "THB" ? 10_000 : 1_000;
  const odReliefPerUnitMinor = computeMonthlyInterest(
    toMinorUnits(odUnitMajor),
    debt.annualInterestRate
  );

  const handleDeleteDebt = () => {
    startTransition(async () => {
      try {
        await deleteDebtAction(debt.id);
        showToast({
          tone: "info",
          message:
            lang === "th"
              ? `ลบ "${debt.name}" เรียบร้อยแล้ว`
              : `Deleted "${debt.name}"`,
        });
        router.push("/debts");
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message: err instanceof Error ? err.message : t.common.genericError,
        });
      }
    });
  };

  const handleConfirmUndoPayment = () => {
    if (!undoPaymentId) return;
    const id = undoPaymentId;
    startTransition(async () => {
      try {
        await deletePaymentAction(id);
        setUndoPaymentId(null);
        showToast({
          tone: "info",
          message:
            lang === "th"
              ? "ลบประวัติการจ่ายและคืนยอดคงเหลือแล้ว"
              : "Payment removed and balance restored",
        });
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message: err instanceof Error ? err.message : t.common.genericError,
        });
      }
    });
  };

  const handleConfirmUndoAdjustment = () => {
    if (!undoAdjustmentId) return;
    const id = undoAdjustmentId;
    startTransition(async () => {
      try {
        await deleteBalanceAdjustmentAction(id);
        setUndoAdjustmentId(null);
        showToast({
          tone: "info",
          message:
            lang === "th"
              ? "ลบประวัติการปรับยอดและคืนยอดคงเหลือแล้ว"
              : "Adjustment removed and balance restored",
        });
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message: err instanceof Error ? err.message : t.common.genericError,
        });
      }
    });
  };

  // Trimmed to 3 high-signal presets per input (respecting <=4 working memory rule)
  const oneTimePresets =
    currency === "THB" ? [5000, 10000, 50000] : [250, 1000, 5000];
  const recurringPresets =
    currency === "THB" ? [1000, 3000, 5000] : [100, 250, 500];

  return (
    <div className="space-y-6">
      {/* Back link + Header */}
      <div className="space-y-3">
        <Link
          href="/debts"
          className="inline-flex min-h-11 md:min-h-0 items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t.common.backToDebts}
        </Link>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {debt.name}
              </h1>
              <MemberBadge member={owner} fallbackLabel={t.common.unassigned} />
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {debt.status === "paid_off"
                  ? t.common.paidOff
                  : t.categories[debt.category]}
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              {t.debtTypes[debt.debtType]}
              {debt.lender ? ` · ${debt.lender}` : ""}
              {debt.dueDay ? ` · ${t.dashboard.dueDayLabel} ${debt.dueDay}` : ""}
            </p>
            {debt.notes && (
              <p className="text-xs text-[var(--text-muted)] max-w-2xl">
                {debt.notes}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {debt.status === "active" && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPayModal({
                      open: true,
                      kind: "regular",
                      prefilledExtraMinor: 0,
                    })
                  }
                  className="btn-primary min-h-10"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  {dd.logMonthlyPayment}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPayModal({
                      open: true,
                      kind: "extra_lump_sum",
                      prefilledExtraMinor: 0,
                    })
                  }
                  className="btn-secondary min-h-10"
                >
                  <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                  {dd.payExtraLumpSum}
                </button>
              </>
            )}

            <ActionMenu
              label={t.common.manage}
              items={[
                {
                  id: "adjust",
                  label: dd.adjustBalance,
                  icon: (
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  ),
                  onSelect: () => setAdjustOpen(true),
                },
                {
                  id: "edit",
                  label: t.common.edit,
                  icon: <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />,
                  onSelect: () => setEditOpen(true),
                },
                {
                  id: "delete",
                  label: t.common.delete,
                  tone: "danger",
                  dividerBefore: true,
                  icon: <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />,
                  onSelect: () => setDeleteOpen(true),
                },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Ledger Summary Band */}
      <section className="ledger-sheet p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {dd.remainingBalance}
            </div>
            <div className="mt-1 text-3xl sm:text-4xl font-bold tabular-nums">
              {formatMoney(debt.currentBalance, currency)}
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              {dd.originalBalance}: {formatMoney(debt.originalBalance, currency)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                {dd.interestRate}
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums">
                {debt.annualInterestRate.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                {dd.monthlyMinimum}
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums">
                {formatMoney(reqMin, currency)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                {dd.estTotalInterest}
              </div>
              <div
                className="mt-0.5 text-base font-semibold tabular-nums"
                style={{ color: "var(--warn)" }}
              >
                {sim.baseline.interestOnlyNoPrincipal
                  ? t.dashboard.interestOnlyShort
                  : sim.baseline.negativeAmortization
                    ? "—"
                    : formatMoney(sim.baseline.totalInterest, currency)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                {dd.estPayoffDate}
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums">
                {debt.status === "paid_off"
                  ? t.common.paidOff
                  : sim.baseline.interestOnlyNoPrincipal
                    ? t.dashboard.neverInterestOnly
                    : sim.baseline.negativeAmortization
                      ? "—"
                      : formatMonthLabel(sim.baseline.payoffMonth, lang)}
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="flex items-center gap-3">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${paidPct}%`,
                backgroundColor: "var(--accent)",
              }}
            />
          </div>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
            {paidPct}% {t.dashboard.paidOffProgress}
          </span>
        </div>

        {sim.baseline.negativeAmortization && debt.status === "active" && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md px-3.5 py-2.5 text-sm font-medium"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.dashboard.negativeAmortWarning}</span>
          </div>
        )}

        {sim.baseline.interestOnlyNoPrincipal && debt.status === "active" && (
          <div
            className="flex flex-col gap-1 rounded-md px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: "var(--warn-soft)",
              color: "var(--warn)",
            }}
          >
            <span className="font-semibold">{t.dashboard.interestOnlyNotice}</span>
            {odReliefPerUnitMinor > 0 && (
              <span className="tabular-nums">
                {dd.odReliefPrefix}{" "}
                <strong>
                  {formatMoney(toMinorUnits(odUnitMajor), currency, {
                    hideZeroDecimals: true,
                  })}
                </strong>{" "}
                {dd.odReliefMiddle}{" "}
                <strong>
                  {formatMoney(odReliefPerUnitMinor, currency)}
                  {t.common.perMonth}
                </strong>
              </span>
            )}
          </div>
        )}
      </section>

      {/* Per-Debt Excess Payment Simulator (collapsible to reduce cognitive load; expanded by default on OD) */}
      {debt.status === "active" && debt.currentBalance > 0 && (
        <section className="ledger-sheet p-5 sm:p-6 space-y-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-editorial flex items-center gap-2 text-lg font-semibold">
                <Calculator
                  className="h-4 w-4 text-[var(--accent)]"
                  aria-hidden="true"
                />
                {dd.simulatorTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {dd.simulatorSub}
              </p>
            </div>
            <div className="flex items-center gap-2 self-start">
              {simExpanded && hasSimulationInput && (
                <button
                  type="button"
                  onClick={() => {
                    setOneTimeExtraInput("");
                    setRecurringExtraInput("");
                    setShowSimSchedule(false);
                  }}
                  className="btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {dd.resetSim}
                </button>
              )}
              <button
                type="button"
                aria-expanded={simExpanded}
                onClick={() => setSimExpanded((v) => !v)}
                className="btn-secondary !px-3 !py-1.5 !text-xs"
              >
                {simExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {dd.collapseSimulator}
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    {dd.expandSimulator}
                  </>
                )}
              </button>
            </div>
          </div>

          {simExpanded && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={oneTimeId} className="mb-1.5 block text-sm font-medium">
                    {dd.oneTimeExtraLabel} ({currencyCfg.symbol})
                  </label>
                  <input
                    id={oneTimeId}
                    type="number"
                    step="100"
                    min="0"
                    value={oneTimeExtraInput}
                    onChange={(e) => setOneTimeExtraInput(e.target.value)}
                    placeholder="0"
                    className="input-field tabular-nums"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {oneTimePresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setOneTimeExtraInput(String(preset))}
                        className="min-h-11 md:min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-strong)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        +{currencyCfg.symbol}
                        {preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor={recurringId} className="mb-1.5 block text-sm font-medium">
                    {dd.recurringExtraLabel} ({currencyCfg.symbol})
                  </label>
                  <input
                    id={recurringId}
                    type="number"
                    step="100"
                    min="0"
                    value={recurringExtraInput}
                    onChange={(e) => setRecurringExtraInput(e.target.value)}
                    placeholder="0"
                    className="input-field tabular-nums"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {recurringPresets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRecurringExtraInput(String(preset))}
                        className="min-h-11 md:min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-strong)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        +{currencyCfg.symbol}
                        {preset.toLocaleString()}
                        {t.common.perMonth}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Simulator Results Strip */}
              <div
                className="rounded-md border p-4"
                style={{
                  backgroundColor: hasSimulationInput
                    ? "var(--accent-soft)"
                    : "var(--bg-subtle)",
                  borderColor: hasSimulationInput
                    ? "var(--accent)"
                    : "var(--border-hairline)",
                }}
              >
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {dd.balanceAfterExtra}
                    </div>
                    <div className="mt-1 text-lg font-bold tabular-nums">
                      {formatMoney(sim.balanceAfterImmediateExtra, currency)}
                    </div>
                  </div>
                  {debt.debtType === "interest_only" ? (
                    <>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.newMonthlyInterest}
                        </div>
                        <div
                          className="mt-1 text-lg font-bold tabular-nums"
                          style={{ color: "var(--accent-text)" }}
                        >
                          {formatMoney(sim.monthlyInterestAfter, currency)}
                          {t.common.perMonth}
                        </div>
                        {sim.monthlyInterestSaved > 0 && (
                          <div
                            className="text-[11px] font-medium tabular-nums"
                            style={{ color: "var(--accent-text)" }}
                          >
                            -{formatMoney(sim.monthlyInterestSaved, currency)}
                            {t.common.perMonth}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.estTotalInterest}
                        </div>
                        <div className="mt-1 text-lg font-bold tabular-nums">
                          {sim.simulated.interestOnlyNoPrincipal
                            ? "—"
                            : formatMoney(sim.simulated.totalInterest, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.newPayoffDate}
                        </div>
                        <div className="mt-1 text-lg font-bold tabular-nums">
                          {sim.simulated.monthsToPayoff === 0 &&
                          oneTimeExtraMinor > 0
                            ? t.common.paidOff
                            : sim.simulated.interestOnlyNoPrincipal
                              ? t.dashboard.neverInterestOnly
                              : formatMonthLabel(sim.payoffMonthAfter, lang)}
                        </div>
                        {!sim.simulated.interestOnlyNoPrincipal &&
                          sim.simulated.monthsToPayoff > 0 && (
                            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                              {formatDurationMonths(
                                sim.simulated.monthsToPayoff,
                                lang
                              )}
                            </div>
                          )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.interestSaved}
                        </div>
                        <div
                          className="mt-1 text-lg font-bold tabular-nums"
                          style={{ color: "var(--accent-text)" }}
                        >
                          {formatMoney(sim.interestSaved, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.monthsSaved}
                        </div>
                        <div
                          className="mt-1 text-lg font-bold tabular-nums"
                          style={{ color: "var(--accent-text)" }}
                        >
                          {formatDurationMonths(sim.monthsSaved, lang)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {dd.newPayoffDate}
                        </div>
                        <div className="mt-1 text-lg font-bold tabular-nums">
                          {sim.simulated.monthsToPayoff === 0 &&
                          oneTimeExtraMinor > 0
                            ? t.common.paidOff
                            : formatMonthLabel(sim.payoffMonthAfter, lang)}
                        </div>
                        {sim.payoffMonthBefore &&
                          sim.payoffMonthBefore !== sim.payoffMonthAfter && (
                            <div className="text-[11px] text-[var(--text-muted)] line-through tabular-nums">
                              {formatMonthLabel(sim.payoffMonthBefore, lang)}
                            </div>
                          )}
                      </div>
                    </>
                  )}
                </div>

                {hasSimulationInput && (
                  <div
                    className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    {!(
                      debt.debtType === "interest_only" &&
                      recurringExtraMinor > 0
                    ) ? (
                      <label className="inline-flex min-h-11 md:min-h-8 items-center gap-2 text-xs font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showSimSchedule}
                          onChange={(e) => setShowSimSchedule(e.target.checked)}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                        {dd.previewScheduleToggle}
                      </label>
                    ) : (
                      <span className="text-xs text-[var(--text-secondary)]">
                        {dd.previewScheduleToggle}
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {oneTimeExtraMinor > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPayModal({
                              open: true,
                              kind: "extra_lump_sum",
                              prefilledExtraMinor: oneTimeExtraMinor,
                            })
                          }
                          className="btn-primary !px-3.5 !py-1.5 !text-xs"
                        >
                          <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                          {dd.commitExtraBtn} (
                          {formatMoney(oneTimeExtraMinor, currency)})
                        </button>
                      )}
                      {recurringExtraMinor > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPayModal({
                              open: true,
                              kind: "regular",
                              prefilledExtraMinor: recurringExtraMinor,
                            })
                          }
                          className="btn-secondary !px-3.5 !py-1.5 !text-xs"
                        >
                          <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          {dd.commitRecurringBtn} (+
                          {formatMoney(recurringExtraMinor, currency)})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* Installment Schedule & Real Payment History */}
      <section className="ledger-sheet overflow-hidden">
        <div
          className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <h2 className="font-editorial text-lg font-semibold">
            {dd.scheduleTitle}
          </h2>

          <div
            role="tablist"
            aria-label={dd.scheduleTitle}
            onKeyDown={(e) => {
              const order: Array<"projected" | "history" | "adjustments"> = [
                "projected",
                "history",
                "adjustments",
              ];
              const idMap = {
                projected: projectedTabId,
                history: historyTabId,
                adjustments: adjustmentsTabId,
              };
              const idx = order.indexOf(scheduleTab);
              let next: "projected" | "history" | "adjustments" | null = null;
              if (e.key === "ArrowRight") next = order[(idx + 1) % order.length];
              else if (e.key === "ArrowLeft")
                next = order[(idx - 1 + order.length) % order.length];
              else if (e.key === "Home") next = order[0];
              else if (e.key === "End") next = order[order.length - 1];
              if (next) {
                e.preventDefault();
                setScheduleTab(next);
                document.getElementById(idMap[next])?.focus();
              }
            }}
            className="inline-flex flex-wrap rounded-md p-1 self-start"
            style={{ backgroundColor: "var(--bg-subtle)" }}
          >
            <button
              id={projectedTabId}
              type="button"
              role="tab"
              aria-selected={scheduleTab === "projected"}
              aria-controls={schedulePanelId}
              tabIndex={scheduleTab === "projected" ? 0 : -1}
              onClick={() => setScheduleTab("projected")}
              className="min-h-11 md:min-h-8 rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  scheduleTab === "projected"
                    ? "var(--bg-surface)"
                    : "transparent",
                color:
                  scheduleTab === "projected"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              {dd.projectedTab} ({activeRows.length})
            </button>
            <button
              id={historyTabId}
              type="button"
              role="tab"
              aria-selected={scheduleTab === "history"}
              aria-controls={schedulePanelId}
              tabIndex={scheduleTab === "history" ? 0 : -1}
              onClick={() => setScheduleTab("history")}
              className="min-h-11 md:min-h-8 rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  scheduleTab === "history"
                    ? "var(--bg-surface)"
                    : "transparent",
                color:
                  scheduleTab === "history"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              {dd.historyTab} ({payments.length})
            </button>
            <button
              id={adjustmentsTabId}
              type="button"
              role="tab"
              aria-selected={scheduleTab === "adjustments"}
              aria-controls={schedulePanelId}
              tabIndex={scheduleTab === "adjustments" ? 0 : -1}
              onClick={() => setScheduleTab("adjustments")}
              className="min-h-11 md:min-h-8 rounded px-3 py-1 text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  scheduleTab === "adjustments"
                    ? "var(--bg-surface)"
                    : "transparent",
                color:
                  scheduleTab === "adjustments"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              {dd.adjustmentsTab} ({adjustments.length})
            </button>
          </div>
        </div>

        <div
          id={schedulePanelId}
          role="tabpanel"
          aria-labelledby={
            scheduleTab === "projected"
              ? projectedTabId
              : scheduleTab === "history"
                ? historyTabId
                : adjustmentsTabId
          }
        >

        {/* Tab 1: Projected Installments (paginated to avoid inner scroll trap) */}
        {scheduleTab === "projected" && (
          <div>
            {activeRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
                {debt.status === "paid_off"
                  ? t.common.paidOff
                  : sim.baseline.interestOnlyNoPrincipal
                    ? dd.interestOnlyScheduleHint
                    : sim.baseline.negativeAmortization
                      ? t.dashboard.negativeAmortWarning
                      : "—"}
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <tr className="text-xs font-semibold">
                        <th className="px-4 py-2.5">{dd.table.num}</th>
                        <th className="px-4 py-2.5 whitespace-nowrap">{dd.table.month}</th>
                        <th className="px-4 py-2.5 whitespace-nowrap">{dd.table.dueDate}</th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.payment}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.principal}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.extraPrincipal}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.interest}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.endingBalance}
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      className="divide-y tabular-nums"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      {visibleRows.map((row) => (
                        <tr
                          key={row.installmentNumber}
                          className="hover:bg-[var(--bg-subtle)]/40"
                        >
                          <td className="px-4 py-2.5 text-xs text-[var(--text-muted)]">
                            #{row.installmentNumber}
                          </td>
                          <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                            {formatMonthLabel(row.billingMonth, lang)}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {formatIsoDate(row.dueDate, lang)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold">
                            {formatMoney(row.payment, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {formatMoney(row.principal, currency)}
                          </td>
                          <td
                            className="px-4 py-2.5 text-right font-medium"
                            style={{
                              color:
                                row.extraPrincipal > 0
                                  ? "var(--accent-text)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {row.extraPrincipal > 0
                              ? `+${formatMoney(row.extraPrincipal, currency)}`
                              : "—"}
                          </td>
                          <td
                            className="px-4 py-2.5 text-right"
                            style={{
                              color:
                                row.interest > 0
                                  ? "var(--warn)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {formatMoney(row.interest, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold">
                            {formatMoney(row.endingBalance, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile stacked schedule cards */}
                <ul
                  className="md:hidden divide-y tabular-nums"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  {visibleRows.map((row) => (
                    <li key={row.installmentNumber} className="p-4 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs font-medium text-[var(--text-muted)]">
                            #{row.installmentNumber}
                          </span>
                          <span className="text-sm font-semibold">
                            {formatMonthLabel(row.billingMonth, lang)}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatIsoDate(row.dueDate, lang)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                        <div>
                          <div className="text-[var(--text-muted)]">{dd.table.payment}</div>
                          <div className="font-semibold text-sm">
                            {formatMoney(row.payment, currency)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[var(--text-muted)]">{dd.table.endingBalance}</div>
                          <div className="font-semibold text-sm">
                            {formatMoney(row.endingBalance, currency)}
                          </div>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)]">{dd.table.principal}: </span>
                          <span className="font-medium">
                            {formatMoney(row.principal, currency)}
                          </span>
                          {row.extraPrincipal > 0 && (
                            <span
                              className="ml-1 font-semibold"
                              style={{ color: "var(--accent-text)" }}
                            >
                              (+{formatMoney(row.extraPrincipal, currency)})
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-[var(--text-muted)]">{dd.table.interest}: </span>
                          <span
                            className="font-medium"
                            style={{
                              color:
                                row.interest > 0
                                  ? "var(--warn)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {formatMoney(row.interest, currency)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                {activeRows.length > 12 && (
                  <div
                    className="flex justify-center border-t px-4 py-3"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowAllRows((v) => !v)}
                      className="btn-secondary !text-xs"
                    >
                      {showAllRows
                        ? dd.showFirst12
                        : `${dd.showAllInstallments} (${activeRows.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Tab 2: Real Logged Payments */}
        {scheduleTab === "history" && (
          <div>
            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
                {dd.noPaymentsYet}
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <tr className="text-xs font-semibold">
                        <th className="px-4 py-2.5">{dd.table.dueDate}</th>
                        <th className="px-4 py-2.5">{dd.table.type}</th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.payment}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.principal}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.extraPrincipal}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.interest}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.endingBalance}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {t.common.actions}
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      className="divide-y tabular-nums"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      {payments.map((p) => (
                        <tr
                          key={p.id}
                          className="hover:bg-[var(--bg-subtle)]/40"
                        >
                          <td className="px-4 py-3">
                            <div className="font-medium whitespace-nowrap">
                              {formatIsoDate(p.paymentDate, lang)}
                            </div>
                            {p.note && (
                              <div className="text-xs text-[var(--text-muted)]">
                                {p.note}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className="text-xs font-semibold"
                              style={{
                                color:
                                  p.paymentKind === "extra_lump_sum" ||
                                  p.extraPrincipal > 0
                                    ? "var(--accent-text)"
                                    : "var(--text-secondary)",
                              }}
                            >
                              {p.paymentKind === "extra_lump_sum"
                                ? dd.kindBadges.extra_lump_sum
                                : p.extraPrincipal > 0
                                  ? dd.kindBadges.withExcess
                                  : dd.kindBadges.regular}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {formatMoney(p.totalPaid, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {formatMoney(p.principalPortion, currency)}
                          </td>
                          <td
                            className="px-4 py-3 text-right font-semibold"
                            style={{
                              color:
                                p.extraPrincipal > 0
                                  ? "var(--accent-text)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {p.extraPrincipal > 0
                              ? `+${formatMoney(p.extraPrincipal, currency)}`
                              : "—"}
                          </td>
                          <td
                            className="px-4 py-3 text-right"
                            style={{ color: "var(--warn)" }}
                          >
                            {formatMoney(p.interestPortion, currency)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {formatMoney(p.balanceAfter, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setUndoPaymentId(p.id)}
                              aria-label={`${t.common.delete} ${formatIsoDate(p.paymentDate, lang)}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile stacked payment history */}
                <ul
                  className="md:hidden divide-y tabular-nums"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  {payments.map((p) => (
                    <li key={p.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold">
                            {formatIsoDate(p.paymentDate, lang)}
                          </div>
                          <span
                            className="text-xs font-semibold"
                            style={{
                              color:
                                p.paymentKind === "extra_lump_sum" ||
                                p.extraPrincipal > 0
                                  ? "var(--accent-text)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {p.paymentKind === "extra_lump_sum"
                              ? dd.kindBadges.extra_lump_sum
                              : p.extraPrincipal > 0
                                ? dd.kindBadges.withExcess
                                : dd.kindBadges.regular}
                          </span>
                          {p.note && (
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {p.note}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setUndoPaymentId(p.id)}
                          aria-label={`${t.common.delete} ${formatIsoDate(p.paymentDate, lang)}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                        <div>
                          <div className="text-[var(--text-muted)]">{dd.table.payment}</div>
                          <div className="font-semibold text-sm">
                            {formatMoney(p.totalPaid, currency)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[var(--text-muted)]">{dd.table.endingBalance}</div>
                          <div className="font-semibold text-sm">
                            {formatMoney(p.balanceAfter, currency)}
                          </div>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)]">{dd.table.principal}: </span>
                          <span>{formatMoney(p.principalPortion, currency)}</span>
                          {p.extraPrincipal > 0 && (
                            <span
                              className="ml-1 font-semibold"
                              style={{ color: "var(--accent-text)" }}
                            >
                              (+{formatMoney(p.extraPrincipal, currency)})
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-[var(--text-muted)]">{dd.table.interest}: </span>
                          <span style={{ color: "var(--warn)" }}>
                            {formatMoney(p.interestPortion, currency)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}

        {/* Tab 3: Balance Adjustments */}
        {scheduleTab === "adjustments" && (
          <div>
            {adjustments.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
                {dd.noAdjustmentsYet}
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <tr className="text-xs font-semibold">
                        <th className="px-4 py-2.5">{t.common.date}</th>
                        <th className="px-4 py-2.5">{dd.adjustModal.reasonLabel}</th>
                        <th className="px-4 py-2.5 text-right">{t.common.amount}</th>
                        <th className="px-4 py-2.5 text-right">
                          {dd.table.endingBalance}
                        </th>
                        <th className="px-4 py-2.5 text-right">
                          {t.common.actions}
                        </th>
                      </tr>
                    </thead>
                    <tbody
                      className="divide-y tabular-nums"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      {adjustments.map((adj) => (
                        <tr key={adj.id}>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {formatIsoDate(adj.adjustmentDate, lang)}
                          </td>
                          <td className="px-4 py-3">{adj.reason}</td>
                          <td
                            className="px-4 py-3 text-right font-semibold"
                            style={{
                              color:
                                adj.deltaAmount > 0
                                  ? "var(--warn)"
                                  : "var(--accent-text)",
                            }}
                          >
                            {formatMoney(adj.deltaAmount, currency, {
                              signed: true,
                            })}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold">
                            {formatMoney(adj.balanceAfter, currency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setUndoAdjustmentId(adj.id)}
                              aria-label={`${t.common.delete} ${adj.reason}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile stacked adjustments */}
                <ul
                  className="md:hidden divide-y tabular-nums"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  {adjustments.map((adj) => (
                    <li key={adj.id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold">{adj.reason}</div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {formatIsoDate(adj.adjustmentDate, lang)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setUndoAdjustmentId(adj.id)}
                          aria-label={`${t.common.delete} ${adj.reason}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex items-baseline justify-between text-xs">
                        <span
                          className="text-sm font-semibold"
                          style={{
                            color:
                              adj.deltaAmount > 0
                                ? "var(--warn)"
                                : "var(--accent-text)",
                          }}
                        >
                          {formatMoney(adj.deltaAmount, currency, {
                            signed: true,
                          })}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {dd.table.endingBalance}:{" "}
                          <strong className="text-[var(--text-primary)]">
                            {formatMoney(adj.balanceAfter, currency)}
                          </strong>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteDebt}
        title={t.debts.deleteConfirmTitle}
        body={
          <>
            <strong className="text-[var(--text-primary)]">{debt.name}</strong>
            {" — "}
            {t.debts.deleteConfirmBody}
          </>
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        tone="danger"
        pending={isPending}
      />

      <ConfirmDialog
        open={Boolean(undoPaymentId)}
        onClose={() => setUndoPaymentId(null)}
        onConfirm={handleConfirmUndoPayment}
        title={t.common.delete}
        body={dd.undoPaymentConfirm}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        tone="danger"
        pending={isPending}
      />

      <ConfirmDialog
        open={Boolean(undoAdjustmentId)}
        onClose={() => setUndoAdjustmentId(null)}
        onConfirm={handleConfirmUndoAdjustment}
        title={t.common.delete}
        body={dd.undoAdjustmentConfirm}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        tone="danger"
        pending={isPending}
      />

      <DebtFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingDebt={debt}
        members={members}
        currencyCode={currency}
        language={lang}
      />

      <LogPaymentModal
        open={payModal.open}
        onClose={() => setPayModal((p) => ({ ...p, open: false }))}
        debt={debt}
        initialKind={payModal.kind}
        prefilledExtraMinor={payModal.prefilledExtraMinor}
        currencyCode={currency}
        language={lang}
      />

      <AdjustBalanceModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        debt={debt}
        currencyCode={currency}
        language={lang}
      />
    </div>
  );
}

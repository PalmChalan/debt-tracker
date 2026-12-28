"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  TrendingDown,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AppSettingsRow,
  DebtRow,
  FamilyMemberRow,
  PaymentRow,
} from "@/db/schema";
import { DebtFormModal } from "@/components/DebtFormModal";
import { LogPaymentModal } from "@/components/LogPaymentModal";
import { MemberBadge } from "@/components/MemberBadge";
import { useToast } from "@/components/ToastProvider";
import { deletePaymentAction, logPaymentAction } from "@/lib/actions/debts";
import {
  computeMonthlyInterest,
  computeRequiredMinimum,
  generateProjectedSchedule,
  simulatePortfolioPayoff,
} from "@/lib/finance/engine";
import {
  formatMoney,
  formatMonthLabel,
  getCurrentYearMonth,
  getTodayIso,
} from "@/lib/finance/money";
import { formatDurationMonths, getDictionary } from "@/lib/i18n";

interface DashboardClientProps {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
  debts: DebtRow[];
  payments: PaymentRow[];
}

export function DashboardClient({
  settings,
  members,
  debts,
  payments,
}: DashboardClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [quickPayingId, setQuickPayingId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [payModal, setPayModal] = useState<{
    open: boolean;
    debt: DebtRow | null;
    kind: "regular" | "extra_lump_sum";
  }>({ open: false, debt: null, kind: "regular" });

  const lang = settings.language;
  const currency = settings.currencyCode;
  const t = getDictionary(lang);
  const currentYM = getCurrentYearMonth();
  const todayDay = new Date().getDate();

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const hasUnassigned = useMemo(
    () => debts.some((d) => !d.ownerId),
    [debts]
  );

  const filteredDebts = useMemo(() => {
    if (selectedMemberId === "all") return debts;
    if (selectedMemberId === "unassigned") {
      return debts.filter((d) => !d.ownerId);
    }
    return debts.filter((d) => d.ownerId === selectedMemberId);
  }, [debts, selectedMemberId]);

  const activeDebts = useMemo(
    () =>
      filteredDebts.filter((d) => d.status === "active" && d.currentBalance > 0),
    [filteredDebts]
  );

  const summary = useMemo(() => {
    let totalRemaining = 0;
    let totalOriginal = 0;
    let totalMonthlyMin = 0;
    let totalMonthlyInt = 0;

    for (const d of activeDebts) {
      totalRemaining += d.currentBalance;
      totalOriginal += Math.max(d.originalBalance, d.currentBalance);
      totalMonthlyMin += computeRequiredMinimum(d);
      totalMonthlyInt +=
        d.debtType === "fixed_zero"
          ? 0
          : computeMonthlyInterest(d.currentBalance, d.annualInterestRate);
    }

    for (const d of filteredDebts) {
      if (d.status === "paid_off") {
        totalOriginal += d.originalBalance;
      }
    }

    const paidPct =
      totalOriginal > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round(((totalOriginal - totalRemaining) / totalOriginal) * 100)
            )
          )
        : 0;

    const interestSharePct =
      totalMonthlyMin > 0
        ? Math.min(100, Math.round((totalMonthlyInt / totalMonthlyMin) * 100))
        : 0;

    const baselineSim = simulatePortfolioPayoff(activeDebts, {
      extraMonthlyBudgetMinor: 0,
      strategy: "minimum_only",
      startYearMonth: currentYM,
    });

    const firstOdDebt =
      activeDebts.find((d) => d.debtType === "interest_only") ?? null;

    return {
      totalRemaining,
      totalOriginal,
      paidPct,
      totalMonthlyMin,
      totalMonthlyInt,
      interestSharePct,
      baselineSim,
      firstOdDebt,
    };
  }, [activeDebts, filteredDebts, currentYM]);

  const paidThisMonthSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of payments) {
      if (p.billingMonth === currentYM && p.paymentKind === "regular") {
        set.add(p.debtId);
      }
    }
    return set;
  }, [payments, currentYM]);

  const ledgerRows = useMemo(() => {
    return [...activeDebts]
      .map((debt) => {
        const isPaid = paidThisMonthSet.has(debt.id);
        const dueDay = debt.dueDay;
        let status: "paid" | "overdue" | "dueSoon" | "upcoming" | "noDueDay";
        if (isPaid) {
          status = "paid";
        } else if (!dueDay) {
          status = "noDueDay";
        } else if (dueDay < todayDay) {
          status = "overdue";
        } else if (dueDay - todayDay <= 5) {
          status = "dueSoon";
        } else {
          status = "upcoming";
        }

        const minPay = computeRequiredMinimum(debt);
        const monthlyInt =
          debt.debtType === "fixed_zero"
            ? 0
            : computeMonthlyInterest(debt.currentBalance, debt.annualInterestRate);
        const schedule = generateProjectedSchedule(debt, {
          startYearMonth: currentYM,
        });

        return { debt, status, minPay, monthlyInt, schedule };
      })
      .sort((a, b) => {
        const order = {
          overdue: 0,
          dueSoon: 1,
          upcoming: 2,
          noDueDay: 3,
          paid: 4,
        };
        if (order[a.status] !== order[b.status]) {
          return order[a.status] - order[b.status];
        }
        return (a.debt.dueDay ?? 99) - (b.debt.dueDay ?? 99);
      });
  }, [activeDebts, paidThisMonthSet, todayDay, currentYM]);

  // Evenly spaced X-axis sampling so the final tick doesn't jump unevenly
  const chartData = useMemo(() => {
    const timeline = summary.baselineSim.timeline;
    if (timeline.length === 0) return [];
    const totalPoints = Math.min(24, timeline.length);
    const points: Array<{ label: string; balance: number }> = [
      {
        label: formatMonthLabel(currentYM, lang),
        balance: Math.round(summary.totalRemaining / 100),
      },
    ];
    for (let k = 1; k <= totalPoints; k++) {
      const idx = Math.min(
        timeline.length - 1,
        Math.round((k / totalPoints) * (timeline.length - 1))
      );
      const pt = timeline[idx];
      const lbl = formatMonthLabel(pt.billingMonth, lang);
      if (points[points.length - 1]?.label !== lbl) {
        points.push({
          label: lbl,
          balance: Math.round(pt.totalBalance / 100),
        });
      }
    }
    return points;
  }, [summary.baselineSim.timeline, summary.totalRemaining, currentYM, lang]);

  const handleQuickPayMinimum = (debt: DebtRow, minPay: number) => {
    setQuickPayingId(debt.id);
    startTransition(async () => {
      try {
        const res = await logPaymentAction({
          debtId: debt.id,
          paymentKind: "regular",
          paymentDate: getTodayIso(),
          billingMonth: currentYM,
          totalPaid: minPay,
          note: null,
        });
        showToast({
          tone: "success",
          message:
            lang === "th"
              ? `บันทึกจ่ายขั้นต่ำ ${formatMoney(minPay, currency)} — ${debt.name}`
              : `Logged minimum ${formatMoney(minPay, currency)} for ${debt.name}`,
          detail: res.paidOff
            ? lang === "th"
              ? `ปิดหนี้ "${debt.name}" เป็น 0 เรียบร้อยแล้ว!`
              : `"${debt.name}" is now cleared to 0!`
            : `${t.debts.remaining}: ${formatMoney(res.balanceAfter, currency)}`,
          action: {
            label: t.common.undo,
            onClick: async () => {
              await deletePaymentAction(res.paymentId);
              router.refresh();
            },
          },
        });
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message:
            err instanceof Error ? err.message : t.common.genericError,
        });
      } finally {
        setQuickPayingId(null);
      }
    });
  };

  const statusTone = (
    status: "paid" | "overdue" | "dueSoon" | "upcoming" | "noDueDay"
  ) => {
    switch (status) {
      case "paid":
        return { color: "var(--accent-text)", dot: "var(--accent)" };
      case "overdue":
        return { color: "var(--danger)", dot: "var(--danger)" };
      case "dueSoon":
        return { color: "var(--warn)", dot: "var(--warn)" };
      default:
        return { color: "var(--text-muted)", dot: "var(--border-strong)" };
    }
  };

  const paidCountThisMonth = ledgerRows.filter((r) => r.status === "paid").length;

  return (
    <div className="space-y-6">
      {/* Editorial Header + Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.dashboard.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="btn-primary min-h-10 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t.common.addDebt}
        </button>
      </div>

      {/* Member Filter Bar */}
      {debts.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t.debts.owner}
        >
          <button
            type="button"
            aria-pressed={selectedMemberId === "all"}
            onClick={() => setSelectedMemberId("all")}
            className="min-h-11 md:min-h-9 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor:
                selectedMemberId === "all"
                  ? "var(--accent-solid)"
                  : "var(--bg-surface)",
              borderColor:
                selectedMemberId === "all"
                  ? "var(--accent-solid)"
                  : "var(--border-strong)",
              color:
                selectedMemberId === "all"
                  ? "#ffffff"
                  : "var(--text-secondary)",
            }}
          >
            {t.common.allFamily}
          </button>
          {members.map((m) => {
            const active = selectedMemberId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedMemberId(m.id)}
                className="min-h-11 md:min-h-9 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--accent-solid)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--accent-solid)"
                    : "var(--border-strong)",
                  color: active ? "#ffffff" : "var(--text-secondary)",
                }}
              >
                {m.name}
              </button>
            );
          })}
          {hasUnassigned && (
            <button
              type="button"
              aria-pressed={selectedMemberId === "unassigned"}
              onClick={() => setSelectedMemberId("unassigned")}
              className="min-h-11 md:min-h-9 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  selectedMemberId === "unassigned"
                    ? "var(--accent-solid)"
                    : "var(--bg-surface)",
                borderColor:
                  selectedMemberId === "unassigned"
                    ? "var(--accent-solid)"
                    : "var(--border-strong)",
                color:
                  selectedMemberId === "unassigned"
                    ? "#ffffff"
                    : "var(--text-secondary)",
              }}
            >
              {t.common.unassigned}
            </button>
          )}
        </div>
      )}

      {/* Empty State */}
      {debts.length === 0 ? (
        <div className="ledger-sheet flex flex-col items-center px-6 py-14 text-center">
          <div
            className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-text)",
            }}
          >
            <Wallet className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-editorial text-xl font-semibold">
            {t.dashboard.emptyTitle}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
            {t.dashboard.emptyBody}
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="btn-primary mt-6"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.dashboard.emptyCta}
          </button>
        </div>
      ) : (
        <>
          {/* Dominant Monthly Ledger Hero Band */}
          <section className="ledger-sheet overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Primary Anchor: Total Remaining Debt */}
              <div
                className="p-6 lg:col-span-5 lg:border-r"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {t.dashboard.totalRemainingDebt}
                </div>
                <div className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                  {formatMoney(summary.totalRemaining, currency)}
                </div>
                <div className="mt-4 space-y-1.5">
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--bg-subtle)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${summary.paidPct}%`,
                        backgroundColor: "var(--accent)",
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                    <span>
                      {summary.paidPct}% {t.dashboard.paidOffProgress}
                    </span>
                    <span>
                      {activeDebts.length}{" "}
                      {lang === "en" && activeDebts.length === 1
                        ? "active debt"
                        : t.dashboard.activeDebtsCount}
                    </span>
                  </div>
                </div>
              </div>

              {/* Supporting Ledger Strip: Monthly Due, Interest Burn, Payoff Horizon */}
              <div
                className="grid grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:col-span-7 border-t lg:border-t-0"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="p-5 sm:p-6 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    {t.dashboard.monthlyMinimumTotal}
                  </div>
                  <div className="mt-2 text-xl font-bold tabular-nums">
                    {formatMoney(summary.totalMonthlyMin, currency)}
                  </div>
                  <div className="mt-2 text-xs text-[var(--text-secondary)] tabular-nums">
                    {paidCountThisMonth}/{ledgerRows.length}{" "}
                    {t.dashboard.statusBadges.paid.toLowerCase()} ·{" "}
                    {formatMonthLabel(currentYM, lang)}
                  </div>
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    {t.dashboard.estMonthlyInterest}
                  </div>
                  <div
                    className="mt-2 text-xl font-bold tabular-nums"
                    style={{ color: "var(--warn)" }}
                  >
                    {formatMoney(summary.totalMonthlyInt, currency)}
                  </div>
                  <div className="mt-2 space-y-1">
                    <div
                      className="h-1 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: "var(--bg-subtle)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${summary.interestSharePct}%`,
                          backgroundColor: "var(--warn)",
                        }}
                      />
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      {summary.interestSharePct}% {t.dashboard.interestShareOfMin}
                    </div>
                  </div>
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[var(--text-muted)]">
                    {t.dashboard.projectedDebtFree}
                  </div>
                  <div className="mt-2 text-xl font-bold tabular-nums">
                    {summary.baselineSim.payoffMonth
                      ? formatMonthLabel(summary.baselineSim.payoffMonth, lang)
                      : summary.baselineSim.interestOnlyStalledDebtIds.length > 0
                        ? t.dashboard.neverInterestOnly
                        : "—"}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {summary.baselineSim.monthsToPayoff > 0
                        ? formatDurationMonths(
                            summary.baselineSim.monthsToPayoff,
                            lang
                          )
                        : summary.baselineSim.interestOnlyStalledDebtIds.length > 0
                          ? t.dashboard.noPayoffOnMinSub
                          : t.dashboard.atCurrentMinimums}
                    </span>
                    <Link
                      href={
                        summary.firstOdDebt
                          ? `/debts/${summary.firstOdDebt.id}`
                          : "/planner"
                      }
                      className="inline-flex items-center gap-1 font-semibold hover:underline"
                      style={{ color: "var(--accent-text)" }}
                    >
                      {summary.firstOdDebt
                        ? t.dashboard.simulateOdPayoff
                        : t.nav.planner}
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Unified Monthly Household Ledger (replaces duplicate checklist + table) */}
          <section className="ledger-sheet overflow-hidden">
            <div
              className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              <div>
                <h2 className="font-editorial text-lg font-semibold">
                  {t.dashboard.dueThisMonth}{" "}
                  <span className="font-sans text-sm font-normal text-[var(--text-muted)]">
                    · {formatMonthLabel(currentYM, lang)}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {t.dashboard.dueThisMonthSub}
                </p>
              </div>
              <Link
                href="/debts"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline self-start sm:self-auto"
                style={{ color: "var(--accent-text)" }}
              >
                {t.dashboard.viewAllDebts}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {ledgerRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
                {t.debts.noActiveDebts}
              </div>
            ) : (
              <>
                {/* Desktop Ruled Ledger Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <tr className="text-xs font-semibold">
                        <th className="px-5 py-3">{t.debts.form.nameLabel}</th>
                        <th className="px-3 py-3 text-right">{t.debts.remaining}</th>
                        <th className="px-3 py-3 text-right">{t.common.apr}</th>
                        <th className="px-3 py-3 text-right">{t.debts.monthlyMin}</th>
                        <th className="px-3 py-3 text-right">
                          {t.debts.monthlyInterest}
                        </th>
                        <th className="px-5 py-3 text-right">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody
                      className="divide-y"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      {ledgerRows.map(
                        ({ debt, status, minPay, monthlyInt, schedule }) => {
                          const owner = debt.ownerId
                            ? memberMap.get(debt.ownerId)
                            : null;
                          const tone = statusTone(status);
                          const isPaid = status === "paid";
                          return (
                            <tr
                              key={debt.id}
                              className="hover:bg-[var(--bg-subtle)]/45 transition-colors"
                            >
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <Link
                                    href={`/debts/${debt.id}`}
                                    className="font-semibold hover:underline"
                                  >
                                    {debt.name}
                                  </Link>
                                  <span
                                    className="inline-flex items-center gap-1 text-xs font-semibold"
                                    style={{ color: tone.color }}
                                  >
                                    {isPaid ? (
                                      <CheckCircle2
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <span
                                        className="h-1.5 w-1.5 rounded-full"
                                        style={{ backgroundColor: tone.dot }}
                                        aria-hidden="true"
                                      />
                                    )}
                                    {t.dashboard.statusBadges[status]}
                                  </span>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                                  <MemberBadge
                                    member={owner}
                                    fallbackLabel={t.common.unassigned}
                                  />
                                  <span>{t.categories[debt.category]}</span>
                                  {debt.dueDay && (
                                    <span>
                                      {t.dashboard.dueDayLabel} {debt.dueDay}
                                    </span>
                                  )}
                                </div>
                                {schedule.interestOnlyNoPrincipal && (
                                  <div
                                    className="mt-1 text-xs font-medium"
                                    style={{ color: "var(--warn)" }}
                                  >
                                    {t.dashboard.interestOnlyNotice}
                                  </div>
                                )}
                                {schedule.negativeAmortization && (
                                  <div
                                    className="mt-1 flex items-center gap-1 text-xs font-medium"
                                    style={{ color: "var(--danger)" }}
                                  >
                                    <AlertTriangle
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    {t.dashboard.negativeAmortWarning}
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-3.5 text-right font-semibold tabular-nums">
                                {formatMoney(debt.currentBalance, currency)}
                              </td>
                              <td className="px-3 py-3.5 text-right tabular-nums text-[var(--text-secondary)]">
                                {debt.annualInterestRate.toFixed(2)}%
                              </td>
                              <td className="px-3 py-3.5 text-right font-semibold tabular-nums">
                                {formatMoney(minPay, currency)}
                              </td>
                              <td
                                className="px-3 py-3.5 text-right tabular-nums"
                                style={{
                                  color:
                                    monthlyInt > 0
                                      ? "var(--warn)"
                                      : "var(--text-muted)",
                                }}
                              >
                                {formatMoney(monthlyInt, currency)}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  {!isPaid && (
                                    <button
                                      type="button"
                                      disabled={
                                        isPending && quickPayingId === debt.id
                                      }
                                      onClick={() =>
                                        handleQuickPayMinimum(debt, minPay)
                                      }
                                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer hover:bg-[var(--accent-soft)] disabled:opacity-55"
                                      style={{
                                        borderColor: "var(--accent)",
                                        color: "var(--accent-text)",
                                        backgroundColor: "var(--bg-surface)",
                                      }}
                                    >
                                      {isPending && quickPayingId === debt.id ? (
                                        <>
                                          <Loader2
                                            className="h-3.5 w-3.5 animate-spin"
                                            aria-hidden="true"
                                          />
                                          {t.common.saving}
                                        </>
                                      ) : (
                                        t.dashboard.paidMinQuick
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPayModal({
                                        open: true,
                                        debt,
                                        kind: isPaid
                                          ? "extra_lump_sum"
                                          : "regular",
                                      })
                                    }
                                    className="btn-secondary !px-3 !py-1.5 !text-xs"
                                  >
                                    {isPaid
                                      ? t.dashboard.payExtra
                                      : t.dashboard.logPayment}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Ledger Rows (>= 44px touch targets, zero horizontal scroll) */}
                <ul
                  className="md:hidden divide-y"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  {ledgerRows.map(
                    ({ debt, status, minPay, monthlyInt, schedule }) => {
                      const owner = debt.ownerId
                        ? memberMap.get(debt.ownerId)
                        : null;
                      const tone = statusTone(status);
                      const isPaid = status === "paid";
                      return (
                        <li key={debt.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <Link
                                href={`/debts/${debt.id}`}
                                className="font-semibold text-base hover:underline"
                              >
                                {debt.name}
                              </Link>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--text-muted)]">
                                <MemberBadge
                                  member={owner}
                                  fallbackLabel={t.common.unassigned}
                                />
                                <span>{t.categories[debt.category]}</span>
                                {debt.dueDay && (
                                  <span>
                                    {t.dashboard.dueDayLabel} {debt.dueDay}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold"
                              style={{ color: tone.color }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: tone.dot }}
                                aria-hidden="true"
                              />
                              {t.dashboard.statusBadges[status]}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.remaining}
                              </div>
                              <div className="mt-0.5 font-semibold text-sm">
                                {formatMoney(debt.currentBalance, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.monthlyMin}
                              </div>
                              <div className="mt-0.5 font-semibold text-sm">
                                {formatMoney(minPay, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.monthlyInterest}
                              </div>
                              <div
                                className="mt-0.5 font-semibold text-sm"
                                style={{
                                  color:
                                    monthlyInt > 0
                                      ? "var(--warn)"
                                      : "var(--text-muted)",
                                }}
                              >
                                {formatMoney(monthlyInt, currency)}
                              </div>
                            </div>
                          </div>

                          {schedule.interestOnlyNoPrincipal && (
                            <p
                              className="text-xs font-medium"
                              style={{ color: "var(--warn)" }}
                            >
                              {t.dashboard.interestOnlyNotice}
                            </p>
                          )}

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            {!isPaid ? (
                              <button
                                type="button"
                                disabled={
                                  isPending && quickPayingId === debt.id
                                }
                                onClick={() =>
                                  handleQuickPayMinimum(debt, minPay)
                                }
                                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer hover:bg-[var(--accent-soft)] disabled:opacity-55"
                                style={{
                                  borderColor: "var(--accent)",
                                  color: "var(--accent-text)",
                                  backgroundColor: "var(--bg-surface)",
                                }}
                              >
                                {isPending && quickPayingId === debt.id ? (
                                  <>
                                    <Loader2
                                      className="h-4 w-4 animate-spin"
                                      aria-hidden="true"
                                    />
                                    {t.common.saving}
                                  </>
                                ) : (
                                  t.dashboard.paidMinQuick
                                )}
                              </button>
                            ) : (
                              <Link
                                href={`/debts/${debt.id}`}
                                className="btn-secondary min-h-11 !text-xs no-underline"
                              >
                                {t.common.viewDetails}
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPayModal({
                                  open: true,
                                  debt,
                                  kind: isPaid ? "extra_lump_sum" : "regular",
                                })
                              }
                              className="btn-secondary min-h-11 !text-xs"
                            >
                              {isPaid
                                ? t.dashboard.payExtra
                                : t.dashboard.logPayment}
                            </button>
                          </div>
                        </li>
                      );
                    }
                  )}
                </ul>
              </>
            )}
          </section>

          {/* Compact Payoff Trajectory Chart */}
          {chartData.length > 1 && (
            <section className="ledger-sheet p-5">
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-editorial flex items-center gap-2 text-lg font-semibold">
                    <TrendingDown
                      className="h-4 w-4 text-[var(--accent)]"
                      aria-hidden="true"
                    />
                    {t.dashboard.payoffTrajectory}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {t.dashboard.payoffTrajectorySub}
                  </p>
                </div>
                <Link
                  href="/planner"
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  style={{ color: "var(--accent-text)" }}
                >
                  {t.dashboard.speedUpLink}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {summary.baselineSim.interestOnlyStalledDebtIds.length > 0 && (
                <p
                  className="mb-3 rounded-md px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--warn-soft)",
                    color: "var(--warn)",
                  }}
                >
                  {t.dashboard.flatOdTrajectoryNote}
                </p>
              )}
              <div
                className="h-[220px] w-full"
                role="img"
                aria-label={`${t.dashboard.payoffTrajectory}: ${formatMoney(
                  summary.totalRemaining,
                  currency
                )} ${
                  summary.baselineSim.payoffMonth
                    ? `→ ${formatMonthLabel(summary.baselineSim.payoffMonth, lang)}`
                    : `(${t.dashboard.noPayoffOnMinSub})`
                }`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="var(--chart-primary)"
                          stopOpacity={0.25}
                        />
                        <stop
                          offset="95%"
                          stopColor="var(--chart-primary)"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-hairline)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      tickFormatter={(v) =>
                        formatMoney(Number(v) * 100, currency, {
                          compact: true,
                          hideZeroDecimals: true,
                        })
                      }
                    />
                    <Tooltip
                      formatter={(value) => [
                        formatMoney(Number(value) * 100, currency),
                        t.dashboard.totalRemainingDebt,
                      ]}
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "6px",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="var(--chart-primary)"
                      strokeWidth={2}
                      fill="url(#balGrad)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </>
      )}

      <DebtFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        members={members}
        currencyCode={currency}
        language={lang}
      />

      <LogPaymentModal
        open={payModal.open}
        onClose={() => setPayModal((p) => ({ ...p, open: false }))}
        debt={payModal.debt}
        initialKind={payModal.kind}
        currencyCode={currency}
        language={lang}
      />
    </div>
  );
}

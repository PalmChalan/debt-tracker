"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Flame,
  Landmark,
  Loader2,
  Percent,
  Plus,
  Sparkles,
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
  DebtType,
  FamilyMemberRow,
  PaymentRow,
} from "@/db/schema";
import { DebtFormModal } from "@/components/DebtFormModal";
import { LogPaymentModal } from "@/components/LogPaymentModal";
import { MemberBadge } from "@/components/MemberBadge";
import { useToast } from "@/components/ToastProvider";
import { DEBT_TYPE_VISUALS } from "@/components/debtVisuals";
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

function DebtTypeIcon({
  debtType,
  className = "h-4 w-4",
}: {
  debtType: DebtType;
  className?: string;
}) {
  switch (debtType) {
    case "credit_card":
      return <CreditCard className={className} aria-hidden="true" />;
    case "fixed_zero":
      return <Percent className={className} aria-hidden="true" />;
    case "interest_only":
      return <Flame className={className} aria-hidden="true" />;
    default:
      return <Landmark className={className} aria-hidden="true" />;
  }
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

  const hasUnassigned = useMemo(() => debts.some((d) => !d.ownerId), [debts]);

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

    const mixMap = new Map<DebtType, number>();

    for (const d of activeDebts) {
      totalRemaining += d.currentBalance;
      totalOriginal += Math.max(d.originalBalance, d.currentBalance);
      totalMonthlyMin += computeRequiredMinimum(d);
      totalMonthlyInt +=
        d.debtType === "fixed_zero"
          ? 0
          : computeMonthlyInterest(d.currentBalance, d.annualInterestRate);
      mixMap.set(d.debtType, (mixMap.get(d.debtType) ?? 0) + d.currentBalance);
    }

    for (const d of filteredDebts) {
      if (d.status === "paid_off") {
        totalOriginal += d.originalBalance;
      }
    }

    const totalCleared = Math.max(0, totalOriginal - totalRemaining);
    const paidPct =
      totalOriginal > 0
        ? Math.min(100, Math.max(0, Math.round((totalCleared / totalOriginal) * 100)))
        : 0;

    const interestSharePct =
      totalMonthlyMin > 0
        ? Math.min(100, Math.round((totalMonthlyInt / totalMonthlyMin) * 100))
        : 0;
    const principalMonthly = Math.max(0, totalMonthlyMin - totalMonthlyInt);
    const principalSharePct = Math.max(0, 100 - interestSharePct);

    const mixSegments = (
      ["reducing_balance", "credit_card", "fixed_zero", "interest_only"] as DebtType[]
    )
      .map((type) => {
        const balance = mixMap.get(type) ?? 0;
        const pct =
          totalRemaining > 0 ? Math.round((balance / totalRemaining) * 100) : 0;
        return { type, balance, pct };
      })
      .filter((seg) => seg.balance > 0);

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
      totalCleared,
      paidPct,
      totalMonthlyMin,
      totalMonthlyInt,
      principalMonthly,
      interestSharePct,
      principalSharePct,
      mixSegments,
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
        return {
          color: "var(--mint-text)",
          bg: "var(--mint-soft)",
          dot: "var(--mint)",
        };
      case "overdue":
        return {
          color: "var(--danger)",
          bg: "var(--danger-soft)",
          dot: "var(--danger)",
        };
      case "dueSoon":
        return {
          color: "var(--warn)",
          bg: "var(--warn-soft)",
          dot: "var(--warn)",
        };
      default:
        return {
          color: "var(--text-secondary)",
          bg: "var(--bg-subtle)",
          dot: "var(--text-muted)",
        };
    }
  };

  const paidCountThisMonth = ledgerRows.filter((r) => r.status === "paid").length;
  const allPaidThisMonth =
    ledgerRows.length > 0 && paidCountThisMonth === ledgerRows.length;

  // Progress Ring SVG math
  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (summary.paidPct / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Header + Member Filter + CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.dashboard.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t.common.addDebt}
        </button>
      </div>

      {/* Member Filter Pills */}
      {debts.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t.debts.owner}
        >
          <button
            type="button"
            aria-pressed={selectedMemberId === "all"}
            onClick={() => setSelectedMemberId("all")}
            className="min-h-10 md:min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer"
            style={{
              backgroundColor:
                selectedMemberId === "all"
                  ? "var(--accent-solid)"
                  : "var(--bg-surface)",
              borderColor:
                selectedMemberId === "all"
                  ? "var(--accent-solid)"
                  : "var(--border-hairline)",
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
                className="min-h-10 md:min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--accent-solid)"
                    : "var(--bg-surface)",
                  borderColor: active
                    ? "var(--accent-solid)"
                    : "var(--border-hairline)",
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
              className="min-h-10 md:min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor:
                  selectedMemberId === "unassigned"
                    ? "var(--accent-solid)"
                    : "var(--bg-surface)",
                borderColor:
                  selectedMemberId === "unassigned"
                    ? "var(--accent-solid)"
                    : "var(--border-hairline)",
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
        <div className="fintech-hero flex flex-col items-center px-6 py-16 text-center">
          <div
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white"
            style={{
              background:
                "linear-gradient(135deg, var(--accent-solid) 0%, var(--mint) 100%)",
            }}
          >
            <Wallet className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-bold">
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
          {/* Bento Hero Grid: Freedom Centerpiece (7 cols) + Monthly Burn Panel (5 cols) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Freedom Hero Card */}
            <section className="fintech-hero flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t.dashboard.totalRemainingDebt}
                  </div>
                  <div className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
                    {formatMoney(summary.totalRemaining, currency)}
                  </div>

                  {/* Debt-Free Target Pill */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {summary.baselineSim.payoffMonth ? (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tabular-nums"
                        style={{
                          backgroundColor: "var(--mint-soft)",
                          color: "var(--mint-text)",
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.dashboard.projectedDebtFree}:{" "}
                        <strong>
                          {formatMonthLabel(
                            summary.baselineSim.payoffMonth,
                            lang
                          )}
                        </strong>
                        {summary.baselineSim.monthsToPayoff > 0 && (
                          <span className="opacity-80">
                            (
                            {formatDurationMonths(
                              summary.baselineSim.monthsToPayoff,
                              lang
                            )}
                            )
                          </span>
                        )}
                      </span>
                    ) : summary.baselineSim.interestOnlyStalledDebtIds.length >
                      0 ? (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: "var(--warn-soft)",
                          color: "var(--warn)",
                        }}
                      >
                        <AlertTriangle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        {t.dashboard.neverInterestOnly}
                      </span>
                    ) : null}

                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {activeDebts.length}{" "}
                      {lang === "en" && activeDebts.length === 1
                        ? "active debt"
                        : t.dashboard.activeDebtsCount}
                    </span>
                  </div>
                </div>

                {/* Tactile Progress Ring */}
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-start sm:self-center">
                  <svg
                    className="h-28 w-28 -rotate-90"
                    viewBox="0 0 104 104"
                    role="img"
                    aria-label={`${summary.paidPct}% ${t.dashboard.paidOffProgress}`}
                  >
                    <defs>
                      <linearGradient
                        id="freedomRingGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="var(--accent)" />
                        <stop offset="100%" stopColor="var(--mint)" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="52"
                      cy="52"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--bg-subtle)"
                      strokeWidth="9"
                    />
                    <circle
                      cx="52"
                      cy="52"
                      r={ringRadius}
                      fill="none"
                      stroke="url(#freedomRingGrad)"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      style={{
                        transition: "stroke-dashoffset 450ms ease",
                      }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-display text-2xl font-extrabold tabular-nums">
                      {summary.paidPct}%
                    </span>
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {lang === "th" ? "ชำระแล้ว" : "cleared"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Debt Mix Composition Bar */}
              {summary.mixSegments.length > 0 && (
                <div
                  className="mt-6 space-y-2.5 border-t pt-5"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {lang === "th" ? "สัดส่วนหนี้ตามประเภท" : "Balance mix by type"}
                    </span>
                    {summary.totalCleared > 0 && (
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: "var(--mint-text)" }}
                      >
                        {lang === "th" ? "ลดลงแล้ว " : "Cleared "}
                        {formatMoney(summary.totalCleared, currency, {
                          compact: true,
                          hideZeroDecimals: true,
                        })}
                      </span>
                    )}
                  </div>

                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] gap-0.5">
                    {summary.mixSegments.map((seg) => (
                      <div
                        key={seg.type}
                        style={{
                          width: `${Math.max(seg.pct, 3)}%`,
                          backgroundColor: DEBT_TYPE_VISUALS[seg.type].barHex,
                        }}
                        title={`${t.debtTypes[seg.type]}: ${formatMoney(seg.balance, currency)} (${seg.pct}%)`}
                      />
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                    {summary.mixSegments.map((seg) => (
                      <span
                        key={seg.type}
                        className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] tabular-nums"
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: DEBT_TYPE_VISUALS[seg.type].barHex,
                          }}
                          aria-hidden="true"
                        />
                        <span>{t.debtTypes[seg.type].split(" (")[0]}</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {seg.pct}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Right Companion Card: Monthly Minimum & Principal-vs-Interest Burn */}
            <section className="ledger-sheet flex flex-col justify-between p-6 lg:col-span-5">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-secondary)]">
                      {t.dashboard.monthlyMinimumTotal}
                    </div>
                    <div className="font-display mt-1.5 text-2xl sm:text-3xl font-extrabold tabular-nums">
                      {formatMoney(summary.totalMonthlyMin, currency)}
                    </div>
                  </div>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums shrink-0"
                    style={{
                      backgroundColor: allPaidThisMonth
                        ? "var(--mint-soft)"
                        : "var(--bg-subtle)",
                      color: allPaidThisMonth
                        ? "var(--mint-text)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {allPaidThisMonth ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {paidCountThisMonth}/{ledgerRows.length}{" "}
                    {t.dashboard.statusBadges.paid}
                  </span>
                </div>

                {/* Principal vs Interest Split Visualizer */}
                <div className="surface-subtle p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[var(--text-secondary)]">
                      {lang === "th"
                        ? "เงินต้นเทียบดอกเบี้ยเดือนนี้"
                        : "Monthly principal vs. interest"}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{ color: "var(--warn)" }}
                    >
                      {summary.interestSharePct}% {t.dashboard.interestShareOfMin}
                    </span>
                  </div>

                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface)] p-0.5 gap-0.5">
                    {summary.principalSharePct > 0 && (
                      <div
                        className="h-full rounded-l-full transition-all duration-300"
                        style={{
                          width: `${summary.principalSharePct}%`,
                          backgroundColor: "var(--mint)",
                          borderRadius:
                            summary.interestSharePct === 0
                              ? "9999px"
                              : undefined,
                        }}
                      />
                    )}
                    {summary.interestSharePct > 0 && (
                      <div
                        className="h-full rounded-r-full transition-all duration-300"
                        style={{
                          width: `${summary.interestSharePct}%`,
                          backgroundColor: "var(--warn)",
                          borderRadius:
                            summary.principalSharePct === 0
                              ? "9999px"
                              : undefined,
                        }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-0.5 tabular-nums">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: "var(--mint)" }}
                          aria-hidden="true"
                        />
                        {lang === "th" ? "ตัดเงินต้น" : "Principal"}
                      </div>
                      <div
                        className="mt-0.5 text-sm font-bold"
                        style={{ color: "var(--mint-text)" }}
                      >
                        {formatMoney(summary.principalMonthly, currency)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center justify-end gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: "var(--warn)" }}
                          aria-hidden="true"
                        />
                        {t.dashboard.estMonthlyInterest}
                      </div>
                      <div
                        className="mt-0.5 text-sm font-bold"
                        style={{ color: "var(--warn)" }}
                      >
                        {formatMoney(summary.totalMonthlyInt, currency)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Footer inside Monthly Burn Card */}
              <div
                className="mt-5 flex items-center justify-between gap-3 border-t pt-4"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <span className="text-xs text-[var(--text-muted)]">
                  {formatMonthLabel(currentYM, lang)}
                </span>
                <Link
                  href={
                    summary.firstOdDebt
                      ? `/debts/${summary.firstOdDebt.id}`
                      : "/planner"
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors no-underline"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent-text)",
                  }}
                >
                  {summary.firstOdDebt
                    ? t.dashboard.simulateOdPayoff
                    : t.dashboard.speedUpLink}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>

          {/* Due This Month Action Queue */}
          <section className="ledger-sheet overflow-hidden">
            <div
              className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              <div>
                <h2 className="font-display text-lg font-bold flex flex-wrap items-baseline gap-2">
                  <span>{t.dashboard.dueThisMonth}</span>
                  <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                    {formatMonthLabel(currentYM, lang)}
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
                {/* Desktop Action Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <tr className="text-xs font-semibold">
                        <th className="px-6 py-3">{t.debts.form.nameLabel}</th>
                        <th className="px-3 py-3 text-right">{t.debts.remaining}</th>
                        <th className="px-3 py-3 text-right">{t.common.apr}</th>
                        <th className="px-3 py-3 text-right">{t.debts.monthlyMin}</th>
                        <th className="px-3 py-3 text-right">
                          {t.debts.monthlyInterest}
                        </th>
                        <th className="px-6 py-3 text-right">{t.common.actions}</th>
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
                          const visual = DEBT_TYPE_VISUALS[debt.debtType];

                          return (
                            <tr
                              key={debt.id}
                              className="hover:bg-[var(--bg-subtle)]/55 transition-colors"
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-start gap-3">
                                  <span
                                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                                    style={{
                                      backgroundColor: visual.softBg,
                                      color: visual.textColor,
                                    }}
                                  >
                                    <DebtTypeIcon debtType={debt.debtType} />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Link
                                        href={`/debts/${debt.id}`}
                                        className="font-bold hover:underline"
                                      >
                                        {debt.name}
                                      </Link>
                                      <span
                                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                        style={{
                                          backgroundColor: tone.bg,
                                          color: tone.color,
                                        }}
                                      >
                                        {isPaid ? (
                                          <CheckCircle2
                                            className="h-3 w-3"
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
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)]">
                                      <MemberBadge
                                        member={owner}
                                        fallbackLabel={t.common.unassigned}
                                        variant="inline"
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
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-4 text-right font-bold tabular-nums">
                                {formatMoney(debt.currentBalance, currency)}
                              </td>
                              <td className="px-3 py-4 text-right tabular-nums text-[var(--text-secondary)]">
                                {debt.annualInterestRate.toFixed(2)}%
                              </td>
                              <td className="px-3 py-4 text-right font-bold tabular-nums">
                                {formatMoney(minPay, currency)}
                              </td>
                              <td
                                className="px-3 py-4 text-right font-semibold tabular-nums"
                                style={{
                                  color:
                                    monthlyInt > 0
                                      ? "var(--warn)"
                                      : "var(--text-muted)",
                                }}
                              >
                                {formatMoney(monthlyInt, currency)}
                              </td>
                              <td className="px-6 py-4 text-right">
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
                                      className="btn-mint !min-h-9 !px-3 !py-1.5 !text-xs"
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
                                    className="btn-secondary !min-h-9 !px-3 !py-1.5 !text-xs"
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

                {/* Mobile Stacked Action Rows */}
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
                      const visual = DEBT_TYPE_VISUALS[debt.debtType];

                      return (
                        <li key={debt.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span
                                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                                style={{
                                  backgroundColor: visual.softBg,
                                  color: visual.textColor,
                                }}
                              >
                                <DebtTypeIcon debtType={debt.debtType} />
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={`/debts/${debt.id}`}
                                  className="font-bold text-base hover:underline"
                                >
                                  {debt.name}
                                </Link>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
                                  <MemberBadge
                                    member={owner}
                                    fallbackLabel={t.common.unassigned}
                                    variant="inline"
                                  />
                                  <span>{t.categories[debt.category]}</span>
                                  {debt.dueDay && (
                                    <span>
                                      {t.dashboard.dueDayLabel} {debt.dueDay}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <span
                              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                              style={{
                                backgroundColor: tone.bg,
                                color: tone.color,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: tone.dot }}
                                aria-hidden="true"
                              />
                              {t.dashboard.statusBadges[status]}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-xl p-3 text-xs tabular-nums bg-[var(--bg-subtle)]">
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.remaining}
                              </div>
                              <div className="mt-0.5 font-bold text-sm">
                                {formatMoney(debt.currentBalance, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.monthlyMin}
                              </div>
                              <div className="mt-0.5 font-bold text-sm">
                                {formatMoney(minPay, currency)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[var(--text-muted)]">
                                {t.debts.monthlyInterest}
                              </div>
                              <div
                                className="mt-0.5 font-bold text-sm"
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

                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            {!isPaid ? (
                              <button
                                type="button"
                                disabled={
                                  isPending && quickPayingId === debt.id
                                }
                                onClick={() =>
                                  handleQuickPayMinimum(debt, minPay)
                                }
                                className="btn-mint min-h-11 !text-xs"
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

          {/* Payoff Trajectory Curve */}
          {chartData.length > 1 && (
            <section className="ledger-sheet p-5 sm:p-6">
              <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display flex items-center gap-2 text-lg font-bold">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent-text)",
                      }}
                    >
                      <TrendingDown className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {t.dashboard.payoffTrajectory}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {t.dashboard.payoffTrajectorySub}
                  </p>
                </div>
                <Link
                  href="/planner"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors no-underline self-start sm:self-auto"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent-text)",
                  }}
                >
                  {t.dashboard.speedUpLink}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {summary.baselineSim.interestOnlyStalledDebtIds.length > 0 && (
                <p
                  className="mb-4 rounded-xl px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--warn-soft)",
                    color: "var(--warn)",
                  }}
                >
                  {t.dashboard.flatOdTrajectoryNote}
                </p>
              )}
              <div
                className="h-[240px] w-full"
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
                    margin={{ top: 10, right: 14, left: 4, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="balStrokeGrad"
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="0"
                      >
                        <stop offset="0%" stopColor="var(--chart-primary)" />
                        <stop offset="100%" stopColor="var(--chart-mint)" />
                      </linearGradient>
                      <linearGradient id="balFillGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor="var(--chart-primary)"
                          stopOpacity={0.32}
                        />
                        <stop
                          offset="95%"
                          stopColor="var(--chart-mint)"
                          stopOpacity={0.01}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 4"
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
                        backgroundColor: "var(--bg-elevated)",
                        border: "1px solid var(--border-strong)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                        boxShadow: "var(--shadow-popover)",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="balance"
                      stroke="url(#balStrokeGrad)"
                      strokeWidth={2.75}
                      fill="url(#balFillGrad)"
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

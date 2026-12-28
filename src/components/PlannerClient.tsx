"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { motion } from "motion/react";
import { ArrowDownRight, CheckCircle2, Flag, Plus } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AppSettingsRow, DebtRow, FamilyMemberRow } from "@/db/schema";
import { CollapsiblePanel } from "@/components/CollapsiblePanel";
import { useAppLanguage } from "@/components/LanguageContext";
import { MemberBadge } from "@/components/MemberBadge";
import {
  AnimatedMoney,
  SPRING_INDICATOR,
  SPRING_LIST,
} from "@/components/MotionPrimitives";
import {
  computeRequiredMinimum,
  simulatePortfolioPayoff,
  type PayoffStrategy,
  type PortfolioPayoffSimulation,
} from "@/lib/finance/engine";
import {
  formatMoney,
  formatMonthLabel,
  getCurrencyConfig,
  getCurrentYearMonth,
  parseMoneyInput,
} from "@/lib/finance/money";
import { formatDurationMonths, getDictionary } from "@/lib/i18n";

const PLANNER_STORAGE_KEY = "family-debt-ledger:planner:v1";

export function PlannerClient({
  settings,
  members,
  debts,
}: {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
  debts: DebtRow[];
}) {
  const lang = useAppLanguage(settings.language);
  const currency = settings.currencyCode;
  const currencyCfg = getCurrencyConfig(currency);
  const t = getDictionary(lang);
  const pl = t.planner;

  const extraBudgetId = useId();
  const lumpSumId = useId();

  const activeDebts = useMemo(
    () => debts.filter((d) => d.status === "active" && d.currentBalance > 0),
    [debts]
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const [extraBudgetInput, setExtraBudgetInput] = useState(
    currency === "THB" ? "5000" : "300"
  );
  const [lumpSumInput, setLumpSumInput] = useState("");
  const [rollover, setRollover] = useState(true);
  const [selectedStrategy, setSelectedStrategy] =
    useState<PayoffStrategy>("avalanche");
  const [customAllocInputs, setCustomAllocInputs] = useState<
    Record<string, string>
  >({});
  const [animateNumbers, setAnimateNumbers] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PLANNER_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        const sameCurrency = !saved.currencyCode || saved.currencyCode === currency;
        if (sameCurrency && typeof saved.extraBudgetInput === "string") {
          setExtraBudgetInput(saved.extraBudgetInput);
        }
        if (sameCurrency && typeof saved.lumpSumInput === "string") {
          setLumpSumInput(saved.lumpSumInput);
        }
        if (typeof saved.rollover === "boolean") {
          setRollover(saved.rollover);
        }
        if (
          saved.selectedStrategy === "minimum_only" ||
          saved.selectedStrategy === "avalanche" ||
          saved.selectedStrategy === "snowball" ||
          saved.selectedStrategy === "custom"
        ) {
          setSelectedStrategy(saved.selectedStrategy);
        }
        if (
          sameCurrency &&
          saved.customAllocInputs &&
          typeof saved.customAllocInputs === "object"
        ) {
          setCustomAllocInputs(saved.customAllocInputs);
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, [currency]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        PLANNER_STORAGE_KEY,
        JSON.stringify({
          currencyCode: currency,
          extraBudgetInput,
          lumpSumInput,
          rollover,
          selectedStrategy,
          customAllocInputs,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    hydrated,
    extraBudgetInput,
    lumpSumInput,
    rollover,
    selectedStrategy,
    customAllocInputs,
  ]);

  const currentMinimumsTotal = useMemo(
    () => activeDebts.reduce((s, d) => s + computeRequiredMinimum(d), 0),
    [activeDebts]
  );

  const extraBudgetMinor = parseMoneyInput(extraBudgetInput);
  const lumpSumMinor = parseMoneyInput(lumpSumInput);
  const currentYM = getCurrentYearMonth();

  const customAllocMinor = useMemo(() => {
    const out: Record<string, number> = {};
    for (const d of activeDebts) {
      out[d.id] = parseMoneyInput(customAllocInputs[d.id] ?? "0");
    }
    return out;
  }, [activeDebts, customAllocInputs]);

  const totalCustomExtraMinor = Object.values(customAllocMinor).reduce(
    (s, v) => s + v,
    0
  );

  const effectiveExtraMinor =
    selectedStrategy === "custom" ? totalCustomExtraMinor : extraBudgetMinor;
  const totalMonthlyCommitment = currentMinimumsTotal + effectiveExtraMinor;

  const simulations = useMemo(() => {
    const minOnly = simulatePortfolioPayoff(activeDebts, {
      extraMonthlyBudgetMinor: 0,
      oneTimeLumpSumMinor: 0,
      strategy: "minimum_only",
      rolloverFreedMinimums: false,
      startYearMonth: currentYM,
    });
    const avalanche = simulatePortfolioPayoff(activeDebts, {
      extraMonthlyBudgetMinor: extraBudgetMinor,
      oneTimeLumpSumMinor: lumpSumMinor,
      strategy: "avalanche",
      rolloverFreedMinimums: rollover,
      startYearMonth: currentYM,
    });
    const snowball = simulatePortfolioPayoff(activeDebts, {
      extraMonthlyBudgetMinor: extraBudgetMinor,
      oneTimeLumpSumMinor: lumpSumMinor,
      strategy: "snowball",
      rolloverFreedMinimums: rollover,
      startYearMonth: currentYM,
    });
    const custom = simulatePortfolioPayoff(activeDebts, {
      extraMonthlyBudgetMinor: totalCustomExtraMinor,
      oneTimeLumpSumMinor: lumpSumMinor,
      strategy: "custom",
      customMonthlyAllocations: customAllocMinor,
      rolloverFreedMinimums: rollover,
      startYearMonth: currentYM,
    });

    return {
      minimum_only: minOnly,
      avalanche,
      snowball,
      custom,
    };
  }, [
    activeDebts,
    extraBudgetMinor,
    lumpSumMinor,
    rollover,
    customAllocMinor,
    totalCustomExtraMinor,
    currentYM,
  ]);

  const chartData = useMemo(() => {
    const maxLen = Math.max(
      simulations.minimum_only.timeline.length,
      simulations.avalanche.timeline.length,
      simulations.snowball.timeline.length,
      simulations.custom.timeline.length
    );
    if (maxLen === 0) return [];

    const getBalanceAt = (
      sim: PortfolioPayoffSimulation,
      idx: number
    ): number => {
      if (idx < sim.timeline.length) {
        return Math.round(sim.timeline[idx].totalBalance / 100);
      }
      const lastBal =
        sim.timeline.length > 0
          ? sim.timeline[sim.timeline.length - 1].totalBalance
          : sim.balanceAfterLumpSum;
      return Math.round(lastBal / 100);
    };

    const getRefPoint = (idx: number) =>
      simulations.minimum_only.timeline[idx] ??
      simulations.avalanche.timeline[idx] ??
      simulations.snowball.timeline[idx] ??
      simulations.custom.timeline[idx];

    const startBal = Math.round(
      simulations.minimum_only.startingTotalBalance / 100
    );
    const rows: Array<{
      label: string;
      minimum_only: number;
      avalanche: number;
      snowball: number;
      custom: number;
    }> = [
      {
        label: formatMonthLabel(currentYM, lang),
        minimum_only: startBal,
        avalanche: Math.round(simulations.avalanche.balanceAfterLumpSum / 100),
        snowball: Math.round(simulations.snowball.balanceAfterLumpSum / 100),
        custom: Math.round(simulations.custom.balanceAfterLumpSum / 100),
      },
    ];

    const sampleCount = Math.min(26, maxLen);
    for (let k = 1; k <= sampleCount; k++) {
      const idx = Math.min(
        maxLen - 1,
        Math.round((k / sampleCount) * (maxLen - 1))
      );
      const refPoint = getRefPoint(idx);
      if (!refPoint) continue;
      const lbl = formatMonthLabel(refPoint.billingMonth, lang);
      if (rows[rows.length - 1]?.label === lbl) continue;
      rows.push({
        label: lbl,
        minimum_only: getBalanceAt(simulations.minimum_only, idx),
        avalanche: getBalanceAt(simulations.avalanche, idx),
        snowball: getBalanceAt(simulations.snowball, idx),
        custom: getBalanceAt(simulations.custom, idx),
      });
    }

    return rows;
  }, [simulations, currentYM, lang]);

  const activeSim = simulations[selectedStrategy];
  const baseline = simulations.minimum_only;

  if (activeDebts.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            {pl.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {pl.subtitle}
          </p>
        </div>
        <div className="fintech-hero flex flex-col items-center px-6 py-16 text-center">
          <p className="text-sm text-[var(--text-secondary)]">
            {pl.noDebtsPrompt}
          </p>
          <Link href="/debts" className="btn-primary mt-5 no-underline">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.common.addDebt}
          </Link>
        </div>
      </div>
    );
  }

  const strategyOrder: PayoffStrategy[] = [
    "minimum_only",
    "avalanche",
    "snowball",
    "custom",
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
          {pl.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {pl.subtitle}
        </p>
      </div>

      {/* Budget Command Center */}
      <section className="fintech-hero overflow-hidden">
        <div
          className="grid grid-cols-1 divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0 border-b"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="px-6 py-4">
            <div className="text-xs text-[var(--text-muted)]">
              {pl.baselineMinimums}
            </div>
            <div className="font-display mt-1 text-xl font-bold tabular-nums">
              {formatMoney(currentMinimumsTotal, currency)}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs text-[var(--text-muted)]">
              {pl.extraBudgetShort}
            </div>
            <div
              className="font-display mt-1 text-xl font-bold tabular-nums"
              style={{ color: "var(--mint-text)" }}
            >
              +
              <AnimatedMoney
                value={effectiveExtraMinor}
                currency={currency}
                animate={animateNumbers}
              />
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs text-[var(--text-muted)]">
              {pl.totalCommitment}
            </div>
            <div className="font-display mt-1 text-xl font-extrabold tabular-nums">
              <AnimatedMoney
                value={totalMonthlyCommitment}
                currency={currency}
                animate={animateNumbers}
              />
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {t.common.perMonth}
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={extraBudgetId}
                className="mb-1.5 block text-sm font-semibold"
              >
                {pl.extraMonthlyLabel} ({currencyCfg.symbol})
              </label>
              <input
                id={extraBudgetId}
                type="number"
                step="500"
                min="0"
                disabled={selectedStrategy === "custom"}
                value={
                  selectedStrategy === "custom"
                    ? String(totalCustomExtraMinor / 100)
                    : extraBudgetInput
                }
                onChange={(e) => {
                  setAnimateNumbers(false);
                  setExtraBudgetInput(e.target.value);
                }}
                className="input-field tabular-nums text-base font-bold disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {selectedStrategy === "custom" && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {pl.customBudgetNote}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor={lumpSumId}
                className="mb-1.5 block text-sm font-semibold"
              >
                {pl.oneTimeLumpLabel} ({currencyCfg.symbol})
              </label>
              <input
                id={lumpSumId}
                type="number"
                step="1000"
                min="0"
                value={lumpSumInput}
                onChange={(e) => {
                  setAnimateNumbers(false);
                  setLumpSumInput(e.target.value);
                }}
                placeholder="0"
                className="input-field tabular-nums text-base font-bold"
              />
            </div>
          </div>

          <label className="inline-flex min-h-10 md:min-h-8 items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={rollover}
              onChange={(e) => {
                setAnimateNumbers(true);
                setRollover(e.target.checked);
              }}
              className="h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            <span>{pl.rolloverLabel}</span>
          </label>
        </div>
      </section>

      {/* Strategy Comparison Selector Cards */}
      <section
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        role="group"
        aria-label={pl.compareTitle}
      >
        {strategyOrder.map((key) => {
          const s = simulations[key];
          const selected = selectedStrategy === key;
          const baselineCompletes = baseline.payoffMonth !== null;
          const interestSaved =
            baselineCompletes && s.payoffMonth !== null
              ? Math.max(0, baseline.totalInterest - s.totalInterest)
              : 0;
          const monthsSaved =
            baselineCompletes && s.payoffMonth !== null
              ? Math.max(0, baseline.monthsToPayoff - s.monthsToPayoff)
              : 0;

          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setAnimateNumbers(true);
                setSelectedStrategy(key);
              }}
              className="interactive-card p-5 text-left cursor-pointer flex flex-col justify-between"
              style={{
                borderColor: selected
                  ? "transparent"
                  : "var(--border-hairline)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              {selected && (
                <motion.span
                  layoutId="planner-strategy-highlight"
                  transition={SPRING_INDICATOR}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[1.125rem] border"
                  style={{
                    borderColor: "var(--accent)",
                    backgroundColor: "var(--accent-soft)",
                  }}
                />
              )}
              <div className="relative z-10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold">
                    {pl.strategies[key]}
                  </span>
                  {key === "avalanche" && (
                    <span
                      className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: "var(--accent-solid)",
                        color: "#ffffff",
                      }}
                    >
                      {pl.recommendedBadge}
                    </span>
                  )}
                  {key === "snowball" && (
                    <span
                      className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: "var(--mint-soft)",
                        color: "var(--mint-text)",
                      }}
                    >
                      {pl.fastestWinBadge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {pl.strategies[`${key}_desc` as const]}
                </p>
              </div>

              <div
                className="relative z-10 mt-5 space-y-2 border-t pt-3.5"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    {pl.debtFreeDate}
                  </span>
                  <span className="font-display font-bold tabular-nums text-sm">
                    {s.payoffMonth
                      ? formatMonthLabel(s.payoffMonth, lang)
                      : s.interestOnlyStalledDebtIds.length > 0
                        ? t.dashboard.neverInterestOnly
                        : "—"}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    {pl.totalInterest}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {s.payoffMonth
                      ? formatMoney(s.totalInterest, currency)
                      : "—"}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-xs font-semibold min-h-4">
                  {key === "minimum_only" ? (
                    <span className="text-[var(--text-muted)] font-normal">
                      {s.payoffMonth
                        ? formatDurationMonths(s.monthsToPayoff, lang)
                        : t.dashboard.noPayoffOnMinSub}
                    </span>
                  ) : s.payoffMonth ? (
                    baselineCompletes ? (
                      <>
                        <span style={{ color: "var(--mint-text)" }}>
                          {pl.interestSaved}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{ color: "var(--mint-text)" }}
                        >
                          {formatMoney(interestSaved, currency, {
                            hideZeroDecimals: true,
                          })}{" "}
                          (
                          {monthsSaved > 0
                            ? formatDurationMonths(monthsSaved, lang)
                            : "—"}
                          )
                        </span>
                      </>
                    ) : (
                      <>
                        <span style={{ color: "var(--mint-text)" }}>
                          {pl.debtFreeIn}
                        </span>
                        <span
                          className="tabular-nums"
                          style={{ color: "var(--mint-text)" }}
                        >
                          {formatDurationMonths(s.monthsToPayoff, lang)}
                        </span>
                      </>
                    )
                  ) : (
                    <span className="text-[var(--text-muted)] font-normal">
                      —
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Custom Allocation Editor */}
      <CollapsiblePanel open={selectedStrategy === "custom"} className="!mt-0">
        <div className="pt-6">
        <section className="ledger-sheet p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold">
                {pl.customPanelTitle}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {pl.customPanelSub}
              </p>
            </div>
            <div className="text-sm font-bold tabular-nums">
              {pl.totalAllocated}:{" "}
              <span style={{ color: "var(--mint-text)" }}>
                <AnimatedMoney
                  value={totalCustomExtraMinor}
                  currency={currency}
                  animate={animateNumbers}
                />
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeDebts.map((d) => {
              const owner = d.ownerId ? memberMap.get(d.ownerId) : null;
              const fieldId = `custom-alloc-${d.id}`;
              return (
                <div key={d.id} className="surface-subtle p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={fieldId}
                      className="text-sm font-bold truncate"
                    >
                      {d.name}
                    </label>
                    <MemberBadge
                      member={owner}
                      fallbackLabel={t.common.unassigned}
                    />
                  </div>
                  <div className="text-xs text-[var(--text-muted)] tabular-nums">
                    {formatMoney(d.currentBalance, currency)} ·{" "}
                    {d.annualInterestRate.toFixed(2)}% {t.common.apr}
                  </div>
                  <input
                    id={fieldId}
                    type="number"
                    step="100"
                    min="0"
                    value={customAllocInputs[d.id] ?? ""}
                    onChange={(e) => {
                      setAnimateNumbers(false);
                      setCustomAllocInputs((prev) => ({
                        ...prev,
                        [d.id]: e.target.value,
                      }));
                    }}
                    placeholder={`+0 ${currencyCfg.symbol}${t.common.perMonth}`}
                    className="input-field tabular-nums"
                  />
                </div>
              );
            })}
          </div>
        </section>
        </div>
      </CollapsiblePanel>

      {/* Multi-line Comparison Chart + Payoff Milestones */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="ledger-sheet lg:col-span-7 p-5 sm:p-6">
          <h2 className="font-display mb-4 text-lg font-bold">
            {pl.chartTitle}
          </h2>
          <div
            className="h-[310px] w-full"
            role="img"
            aria-label={`${pl.chartTitle} — ${pl.strategies[selectedStrategy]}: ${
              activeSim.payoffMonth
                ? `${pl.debtFreeDate} ${formatMonthLabel(activeSim.payoffMonth, lang)}`
                : t.dashboard.noPayoffOnMinSub
            }`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
              >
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
                  formatter={(value, name) => [
                    formatMoney(Number(value) * 100, currency),
                    pl.strategies[name as PayoffStrategy] ?? String(name),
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
                <Legend
                  formatter={(value) =>
                    pl.strategies[value as PayoffStrategy] ?? value
                  }
                  wrapperStyle={{ fontSize: "12px" }}
                />
                <Line
                  type="monotone"
                  dataKey="minimum_only"
                  stroke="var(--chart-muted)"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="avalanche"
                  stroke="var(--chart-mint)"
                  strokeWidth={selectedStrategy === "avalanche" ? 3.25 : 2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="snowball"
                  stroke="var(--chart-secondary)"
                  strokeWidth={selectedStrategy === "snowball" ? 3.25 : 2}
                  strokeDasharray="6 3"
                  dot={false}
                  isAnimationActive={false}
                />
                {(selectedStrategy === "custom" || totalCustomExtraMinor > 0) && (
                  <Line
                    type="monotone"
                    dataKey="custom"
                    stroke="var(--chart-tertiary)"
                    strokeWidth={selectedStrategy === "custom" ? 3.25 : 2}
                    strokeDasharray="2 2"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="ledger-sheet lg:col-span-5 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display flex items-center gap-2.5 text-lg font-bold">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: "var(--mint-soft)",
                  color: "var(--mint-text)",
                }}
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
              </span>
              {pl.milestonesTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {pl.strategies[selectedStrategy]} — {pl.milestonesSub}
            </p>
          </div>

          <ol
            className="divide-y rounded-xl border overflow-hidden"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            {activeSim.payoffMilestones.map((m, idx) => (
              <motion.li
                key={m.debtId}
                layout="position"
                transition={SPRING_LIST}
                className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-subtle)]/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: "var(--mint-soft)",
                      color: "var(--mint-text)",
                    }}
                  >
                    {idx + 1}
                  </span>
                  <Link
                    href={`/debts/${m.debtId}`}
                    className="font-bold text-sm truncate hover:underline"
                  >
                    {m.debtName}
                  </Link>
                </div>
                <div className="flex items-center justify-between gap-2.5 pl-9 sm:pl-0 sm:justify-end shrink-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                    <CheckCircle2
                      className="h-3.5 w-3.5"
                      style={{ color: "var(--mint)" }}
                      aria-hidden="true"
                    />
                    <span>{formatMonthLabel(m.payoffMonth, lang)}</span>
                  </div>
                  <Link
                    href={`/debts/${m.debtId}`}
                    className="pressable inline-flex min-h-11 md:min-h-8 items-center rounded-lg border px-3 py-1 text-xs font-semibold hover:bg-[var(--bg-subtle)] no-underline whitespace-nowrap"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--accent-text)",
                    }}
                  >
                    {pl.logPaymentLink}
                  </Link>
                </div>
              </motion.li>
            ))}
          </ol>

          {activeSim.payoffMonth !== null &&
            activeSim.monthsToPayoff > 0 &&
            selectedStrategy !== "minimum_only" && (
              <div
                className="mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--mint-soft)",
                  color: "var(--mint-text)",
                }}
              >
                <ArrowDownRight
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                {baseline.payoffMonth !== null ? (
                  <span>
                    {pl.interestSaved}:{" "}
                    <strong className="tabular-nums">
                      <AnimatedMoney
                        value={Math.max(
                          0,
                          baseline.totalInterest - activeSim.totalInterest
                        )}
                        currency={currency}
                        animate={animateNumbers}
                      />
                    </strong>
                    {" · "}
                    {pl.monthsSaved}:{" "}
                    <strong className="tabular-nums">
                      {formatDurationMonths(
                        Math.max(
                          0,
                          baseline.monthsToPayoff - activeSim.monthsToPayoff
                        ),
                        lang
                      )}
                    </strong>
                  </span>
                ) : (
                  <span>
                    {pl.debtFreeIn}{" "}
                    <strong className="tabular-nums">
                      {formatDurationMonths(activeSim.monthsToPayoff, lang)}
                    </strong>{" "}
                    ({pl.vsNeverOnMinimums})
                  </span>
                )}
              </div>
            )}
        </section>
      </div>
    </div>
  );
}

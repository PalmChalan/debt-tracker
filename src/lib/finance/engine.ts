import type { DebtType, MinimumPaymentType, PaymentKind } from "@/db/schema";
import { addMonths, clampDueDate, getCurrentYearMonth } from "./money";

export interface DebtCalcInput {
  id: string;
  name: string;
  debtType: DebtType;
  originalBalance: number;
  currentBalance: number;
  annualInterestRate: number;
  minimumPaymentType: MinimumPaymentType;
  minimumPaymentAmount: number;
  minimumPaymentPercent?: number | null;
  totalInstallments?: number | null;
  dueDay?: number | null;
  status?: "active" | "paid_off";
}

export interface PaymentSplitResult {
  totalPaid: number;
  interestPortion: number;
  principalPortion: number;
  extraPrincipal: number;
  totalPrincipalPaid: number;
  balanceAfter: number;
  requiredMinimum: number;
  exceedsPayoff: boolean;
}

export interface ProjectedInstallmentRow {
  installmentNumber: number;
  billingMonth: string;
  dueDate: string;
  startingBalance: number;
  payment: number;
  principal: number;
  extraPrincipal: number;
  interest: number;
  endingBalance: number;
}

export interface ScheduleProjectionResult {
  rows: ProjectedInstallmentRow[];
  balanceAfterLumpSum: number;
  monthsToPayoff: number;
  payoffMonth: string | null;
  totalInterest: number;
  totalPaid: number;
  negativeAmortization: boolean;
  interestOnlyNoPrincipal: boolean;
  cappedAtMaxMonths: boolean;
}

export interface SingleDebtExcessSimulation {
  baseline: ScheduleProjectionResult;
  simulated: ScheduleProjectionResult;
  oneTimeExtraMinor: number;
  recurringMonthlyExtraMinor: number;
  balanceAfterImmediateExtra: number;
  monthlyInterestBefore: number;
  monthlyInterestAfter: number;
  monthlyInterestSaved: number;
  interestSaved: number;
  monthsSaved: number;
  totalSaved: number;
  payoffMonthBefore: string | null;
  payoffMonthAfter: string | null;
}

export type PayoffStrategy = "minimum_only" | "avalanche" | "snowball" | "custom";

export interface PortfolioMonthPoint {
  monthIndex: number;
  billingMonth: string;
  totalBalance: number;
  totalPayment: number;
  totalInterest: number;
  totalPrincipal: number;
  debtBalances: Record<string, number>;
}

export interface PayoffMilestone {
  debtId: string;
  debtName: string;
  payoffMonth: string;
  monthIndex: number;
}

export interface PortfolioPayoffSimulation {
  strategy: PayoffStrategy;
  monthsToPayoff: number;
  payoffMonth: string | null;
  totalInterest: number;
  totalPaid: number;
  startingTotalBalance: number;
  balanceAfterLumpSum: number;
  timeline: PortfolioMonthPoint[];
  payoffMilestones: PayoffMilestone[];
  negativeAmortizationDebtIds: string[];
  interestOnlyStalledDebtIds: string[];
  cappedAtMaxMonths: boolean;
}

export const DEFAULT_MAX_MONTHS = 600; // 50 years safety ceiling

/**
 * Compute one month of interest on a remaining balance (in integer minor units).
 */
export function computeMonthlyInterest(
  balanceMinor: number,
  annualInterestRate: number
): number {
  if (balanceMinor <= 0 || annualInterestRate <= 0) return 0;
  return Math.round(balanceMinor * (annualInterestRate / 100 / 12));
}

/**
 * Compute required monthly minimum payment for a given balance (in minor units).
 */
export function computeRequiredMinimum(
  debt: DebtCalcInput,
  balanceMinor = debt.currentBalance
): number {
  if (balanceMinor <= 0) return 0;
  const interest =
    debt.debtType === "fixed_zero"
      ? 0
      : computeMonthlyInterest(balanceMinor, debt.annualInterestRate);
  const payoffAmount = balanceMinor + interest;

  if (debt.debtType === "interest_only") {
    return interest;
  }

  if (
    debt.debtType === "credit_card" &&
    debt.minimumPaymentType === "percent_of_balance"
  ) {
    const pct = Math.max(0, debt.minimumPaymentPercent ?? 5);
    const percentMin = Math.round(balanceMinor * (pct / 100));
    const floor = Math.max(0, debt.minimumPaymentAmount);
    const rawMin = Math.max(percentMin, floor);
    return Math.min(payoffAmount, rawMin);
  }

  return Math.min(payoffAmount, Math.max(0, debt.minimumPaymentAmount));
}

/**
 * Split an actual payment (regular or standalone extra lump sum) into interest,
 * regular principal, excess principal, and resulting ending balance.
 */
export function computePaymentSplit(
  debt: DebtCalcInput,
  totalPaidMinor: number,
  paymentKind: PaymentKind = "regular",
  customInterestMinor?: number
): PaymentSplitResult {
  const safePaid = Math.max(0, Math.round(totalPaidMinor));
  const currentBal = Math.max(0, debt.currentBalance);
  const defaultInterest =
    paymentKind === "extra_lump_sum" || debt.debtType === "fixed_zero"
      ? 0
      : computeMonthlyInterest(currentBal, debt.annualInterestRate);
  const interestPortion = Math.max(
    0,
    customInterestMinor !== undefined ? Math.round(customInterestMinor) : defaultInterest
  );
  const maxPayoff = currentBal + interestPortion;
  const exceedsPayoff = safePaid > maxPayoff;
  const effectivePaid = Math.min(safePaid, maxPayoff);
  const requiredMinimum = computeRequiredMinimum(debt, currentBal);

  if (paymentKind === "extra_lump_sum") {
    const appliedInterest = Math.min(effectivePaid, interestPortion);
    const extraPrincipal = Math.max(0, effectivePaid - appliedInterest);
    return {
      totalPaid: effectivePaid,
      interestPortion: appliedInterest,
      principalPortion: 0,
      extraPrincipal,
      totalPrincipalPaid: extraPrincipal,
      balanceAfter: Math.max(0, currentBal - extraPrincipal),
      requiredMinimum,
      exceedsPayoff,
    };
  }

  const appliedInterest = Math.min(effectivePaid, interestPortion);
  const totalPrincipalPaid = Math.max(0, effectivePaid - appliedInterest);
  const scheduledTotal = Math.min(requiredMinimum, effectivePaid);
  const principalPortion = Math.max(0, scheduledTotal - appliedInterest);
  const extraPrincipal = Math.max(0, totalPrincipalPaid - principalPortion);
  const balanceAfter = Math.max(0, currentBal - totalPrincipalPaid);

  return {
    totalPaid: effectivePaid,
    interestPortion: appliedInterest,
    principalPortion,
    extraPrincipal,
    totalPrincipalPaid,
    balanceAfter,
    requiredMinimum,
    exceedsPayoff,
  };
}

/**
 * Generate a projected month-by-month installment schedule from currentBalance to 0.
 * Optional one-time extra lump sum is applied directly to principal immediately before month 1.
 */
export function generateProjectedSchedule(
  debt: DebtCalcInput,
  options?: {
    startYearMonth?: string;
    startInstallmentNumber?: number;
    oneTimeExtraMinor?: number;
    recurringMonthlyExtraMinor?: number;
    maxMonths?: number;
  }
): ScheduleProjectionResult {
  const startYM = options?.startYearMonth ?? getCurrentYearMonth();
  const startNum = options?.startInstallmentNumber ?? 1;
  const oneTimeExtra = Math.max(0, Math.round(options?.oneTimeExtraMinor ?? 0));
  const recurringExtra = Math.max(
    0,
    Math.round(options?.recurringMonthlyExtraMinor ?? 0)
  );
  const maxMonths = options?.maxMonths ?? DEFAULT_MAX_MONTHS;

  const initialBalance = Math.max(0, debt.currentBalance);
  const appliedLumpSum = Math.min(initialBalance, oneTimeExtra);
  let balance = initialBalance - appliedLumpSum;

  const rows: ProjectedInstallmentRow[] = [];
  let totalInterest = 0;
  let totalPaid = appliedLumpSum;
  let negativeAmortization = false;
  let interestOnlyNoPrincipal = false;
  let cappedAtMaxMonths = false;

  if (balance === 0) {
    return {
      rows,
      balanceAfterLumpSum: 0,
      monthsToPayoff: 0,
      payoffMonth: appliedLumpSum > 0 ? startYM : null,
      totalInterest: 0,
      totalPaid,
      negativeAmortization: false,
      interestOnlyNoPrincipal: false,
      cappedAtMaxMonths: false,
    };
  }

  for (let i = 0; i < maxMonths && balance > 0; i++) {
    const billingMonth = addMonths(startYM, i);
    const interest =
      debt.debtType === "fixed_zero"
        ? 0
        : computeMonthlyInterest(balance, debt.annualInterestRate);
    const minPayment = computeRequiredMinimum(debt, balance);
    const targetPayment = minPayment + recurringExtra;
    const payoffAmount = balance + interest;
    const payment = Math.min(payoffAmount, targetPayment);

    // Guard against infinite loop if payment doesn't exceed monthly interest
    if (payment <= interest && balance > 0) {
      if (debt.debtType === "interest_only") {
        interestOnlyNoPrincipal = true;
      } else {
        negativeAmortization = true;
      }
      break;
    }

    const totalPrincipal = payment - interest;
    const regularPrincipal = Math.max(
      0,
      Math.min(minPayment, payment) - interest
    );
    const extraPrincipal = Math.max(0, totalPrincipal - regularPrincipal);
    const endingBalance = Math.max(0, balance - totalPrincipal);

    rows.push({
      installmentNumber: startNum + i,
      billingMonth,
      dueDate: clampDueDate(billingMonth, debt.dueDay),
      startingBalance: balance,
      payment,
      principal: regularPrincipal,
      extraPrincipal,
      interest,
      endingBalance,
    });

    totalInterest += interest;
    totalPaid += payment;
    balance = endingBalance;

    if (i === maxMonths - 1 && balance > 0) {
      cappedAtMaxMonths = true;
    }
  }

  return {
    rows,
    balanceAfterLumpSum: initialBalance - appliedLumpSum,
    monthsToPayoff: rows.length,
    payoffMonth: rows.length > 0 ? rows[rows.length - 1].billingMonth : null,
    totalInterest,
    totalPaid,
    negativeAmortization,
    interestOnlyNoPrincipal,
    cappedAtMaxMonths,
  };
}

/**
 * Compare baseline (minimum-only) vs. excess payment (one-time lump sum and/or recurring monthly extra)
 * for a single debt.
 */
export function simulateSingleDebtExcess(
  debt: DebtCalcInput,
  params: {
    oneTimeExtraMinor?: number;
    recurringMonthlyExtraMinor?: number;
    startYearMonth?: string;
    startInstallmentNumber?: number;
  }
): SingleDebtExcessSimulation {
  const oneTimeExtraMinor = Math.max(
    0,
    Math.round(params.oneTimeExtraMinor ?? 0)
  );
  const recurringMonthlyExtraMinor = Math.max(
    0,
    Math.round(params.recurringMonthlyExtraMinor ?? 0)
  );

  const baseline = generateProjectedSchedule(debt, {
    startYearMonth: params.startYearMonth,
    startInstallmentNumber: params.startInstallmentNumber,
  });

  const simulated = generateProjectedSchedule(debt, {
    startYearMonth: params.startYearMonth,
    startInstallmentNumber: params.startInstallmentNumber,
    oneTimeExtraMinor,
    recurringMonthlyExtraMinor,
  });

  const cannotCompare =
    baseline.negativeAmortization ||
    simulated.negativeAmortization ||
    baseline.interestOnlyNoPrincipal ||
    simulated.interestOnlyNoPrincipal;

  const interestSaved = cannotCompare
    ? 0
    : Math.max(0, baseline.totalInterest - simulated.totalInterest);

  const monthsSaved = cannotCompare
    ? 0
    : Math.max(0, baseline.monthsToPayoff - simulated.monthsToPayoff);

  const totalSaved = cannotCompare
    ? 0
    : Math.max(0, baseline.totalPaid - simulated.totalPaid);

  const monthlyInterestBefore =
    debt.debtType === "fixed_zero"
      ? 0
      : computeMonthlyInterest(debt.currentBalance, debt.annualInterestRate);
  const monthlyInterestAfter =
    debt.debtType === "fixed_zero"
      ? 0
      : computeMonthlyInterest(
          simulated.balanceAfterLumpSum,
          debt.annualInterestRate
        );

  return {
    baseline,
    simulated,
    oneTimeExtraMinor,
    recurringMonthlyExtraMinor,
    balanceAfterImmediateExtra: simulated.balanceAfterLumpSum,
    monthlyInterestBefore,
    monthlyInterestAfter,
    monthlyInterestSaved: Math.max(0, monthlyInterestBefore - monthlyInterestAfter),
    interestSaved,
    monthsSaved,
    totalSaved,
    payoffMonthBefore: baseline.payoffMonth,
    payoffMonthAfter: simulated.payoffMonth,
  };
}

function sortPriority(
  debts: DebtCalcInput[],
  balances: Record<string, number>,
  strategy: PayoffStrategy
): DebtCalcInput[] {
  const active = debts.filter((d) => (balances[d.id] ?? 0) > 0);
  if (strategy === "snowball") {
    return active.sort((a, b) => {
      const balDiff = (balances[a.id] ?? 0) - (balances[b.id] ?? 0);
      if (balDiff !== 0) return balDiff;
      return b.annualInterestRate - a.annualInterestRate;
    });
  }
  // avalanche & custom rollover fallback: highest APR first, tie-break smallest balance
  return active.sort((a, b) => {
    const rateDiff = b.annualInterestRate - a.annualInterestRate;
    if (rateDiff !== 0) return rateDiff;
    return (balances[a.id] ?? 0) - (balances[b.id] ?? 0);
  });
}

/**
 * Simulate paying off an entire portfolio of family debts under Minimum Only,
 * Avalanche (highest APR first), Snowball (smallest balance first), or Custom allocation.
 */
export function simulatePortfolioPayoff(
  debts: DebtCalcInput[],
  params: {
    extraMonthlyBudgetMinor: number;
    oneTimeLumpSumMinor?: number;
    strategy: PayoffStrategy;
    customMonthlyAllocations?: Record<string, number>;
    rolloverFreedMinimums?: boolean;
    startYearMonth?: string;
    maxMonths?: number;
  }
): PortfolioPayoffSimulation {
  const startYM = params.startYearMonth ?? getCurrentYearMonth();
  const maxMonths = params.maxMonths ?? DEFAULT_MAX_MONTHS;
  const activeDebts = debts.filter(
    (d) => d.status !== "paid_off" && d.currentBalance > 0
  );

  const balances: Record<string, number> = {};
  let startingTotalBalance = 0;
  for (const d of activeDebts) {
    balances[d.id] = Math.max(0, d.currentBalance);
    startingTotalBalance += balances[d.id];
  }

  if (activeDebts.length === 0 || startingTotalBalance === 0) {
    return {
      strategy: params.strategy,
      monthsToPayoff: 0,
      payoffMonth: null,
      totalInterest: 0,
      totalPaid: 0,
      startingTotalBalance: 0,
      balanceAfterLumpSum: 0,
      timeline: [],
      payoffMilestones: [],
      negativeAmortizationDebtIds: [],
      interestOnlyStalledDebtIds: [],
      cappedAtMaxMonths: false,
    };
  }

  const payoffMilestones: PayoffMilestone[] = [];
  const milestoneRecorded = new Set<string>();

  // Step 0: Apply optional one-time lump sum (except minimum_only)
  let totalPaid = 0;
  let remainingLump =
    params.strategy === "minimum_only"
      ? 0
      : Math.max(0, Math.round(params.oneTimeLumpSumMinor ?? 0));

  if (remainingLump > 0) {
    const ordered = sortPriority(activeDebts, balances, params.strategy);
    for (const d of ordered) {
      if (remainingLump <= 0) break;
      const applied = Math.min(balances[d.id], remainingLump);
      balances[d.id] -= applied;
      remainingLump -= applied;
      totalPaid += applied;
      if (balances[d.id] === 0 && !milestoneRecorded.has(d.id)) {
        milestoneRecorded.add(d.id);
        payoffMilestones.push({
          debtId: d.id,
          debtName: d.name,
          payoffMonth: startYM,
          monthIndex: 0,
        });
      }
    }
  }

  const balanceAfterLumpSum = Object.values(balances).reduce((s, v) => s + v, 0);

  // Baseline sum of initial minimums for rollover calculation
  const initialTotalMinimum = activeDebts.reduce(
    (sum, d) => sum + computeRequiredMinimum(d, balances[d.id]),
    0
  );

  const rolloverEnabled =
    params.strategy === "minimum_only"
      ? false
      : (params.rolloverFreedMinimums ?? true);

  const extraMonthlyBudget =
    params.strategy === "minimum_only"
      ? 0
      : Math.max(0, Math.round(params.extraMonthlyBudgetMinor));

  const timeline: PortfolioMonthPoint[] = [];
  let totalInterest = 0;
  let cappedAtMaxMonths = false;
  const negativeAmortSet = new Set<string>();
  const interestOnlyStalledSet = new Set<string>();

  for (let i = 0; i < maxMonths; i++) {
    const remainingTotal = Object.values(balances).reduce((s, v) => s + v, 0);
    if (remainingTotal <= 0) break;

    const billingMonth = addMonths(startYM, i);
    const monthInterestByDebt: Record<string, number> = {};
    const monthMinByDebt: Record<string, number> = {};
    const monthPaidByDebt: Record<string, number> = {};

    let currentSumMinimums = 0;
    let monthInterestTotal = 0;
    let monthPaymentTotal = 0;
    let monthPrincipalTotal = 0;

    // 1. Accrue interest and calculate required minimums for active debts
    for (const d of activeDebts) {
      const bal = balances[d.id];
      if (bal <= 0) {
        monthInterestByDebt[d.id] = 0;
        monthMinByDebt[d.id] = 0;
        monthPaidByDebt[d.id] = 0;
        continue;
      }
      const interest =
        d.debtType === "fixed_zero"
          ? 0
          : computeMonthlyInterest(bal, d.annualInterestRate);
      const minPay = computeRequiredMinimum(d, bal);
      monthInterestByDebt[d.id] = interest;
      monthMinByDebt[d.id] = minPay;
      monthPaidByDebt[d.id] = 0;
      currentSumMinimums += minPay;
    }

    // 2. Pay minimums on every active debt first
    for (const d of activeDebts) {
      const bal = balances[d.id];
      if (bal <= 0) continue;
      const interest = monthInterestByDebt[d.id];
      const minPay = monthMinByDebt[d.id];
      const payoff = bal + interest;
      const actualMin = Math.min(payoff, minPay);

      monthPaidByDebt[d.id] += actualMin;
      const principalReduction = actualMin - interest;
      balances[d.id] = Math.max(0, bal - principalReduction);

      monthInterestTotal += interest;
      monthPaymentTotal += actualMin;
      monthPrincipalTotal += principalReduction;
    }

    // 3. Allocate extra budget (+ rolled-over freed minimums from paid-off debts)
    let extraPool = 0;
    if (params.strategy === "avalanche" || params.strategy === "snowball") {
      const rollover = rolloverEnabled
        ? Math.max(0, initialTotalMinimum - currentSumMinimums)
        : 0;
      extraPool = extraMonthlyBudget + rollover;

      const ordered = sortPriority(activeDebts, balances, params.strategy);
      for (const d of ordered) {
        if (extraPool <= 0) break;
        const bal = balances[d.id];
        if (bal <= 0) continue;
        const applied = Math.min(bal, extraPool);
        balances[d.id] -= applied;
        extraPool -= applied;
        monthPaidByDebt[d.id] += applied;
        monthPaymentTotal += applied;
        monthPrincipalTotal += applied;
      }
    } else if (params.strategy === "custom") {
      const customMap = params.customMonthlyAllocations ?? {};
      let leftover = rolloverEnabled
        ? Math.max(0, initialTotalMinimum - currentSumMinimums)
        : 0;

      for (const d of activeDebts) {
        const allocated = Math.max(0, Math.round(customMap[d.id] ?? 0));
        if (allocated <= 0) continue;
        const bal = balances[d.id];
        if (bal <= 0) {
          if (rolloverEnabled) leftover += allocated;
          continue;
        }
        const applied = Math.min(bal, allocated);
        balances[d.id] -= applied;
        monthPaidByDebt[d.id] += applied;
        monthPaymentTotal += applied;
        monthPrincipalTotal += applied;
        if (rolloverEnabled) {
          leftover += allocated - applied;
        }
      }

      if (leftover > 0) {
        const ordered = sortPriority(activeDebts, balances, "avalanche");
        for (const d of ordered) {
          if (leftover <= 0) break;
          const bal = balances[d.id];
          if (bal <= 0) continue;
          const applied = Math.min(bal, leftover);
          balances[d.id] -= applied;
          leftover -= applied;
          monthPaidByDebt[d.id] += applied;
          monthPaymentTotal += applied;
          monthPrincipalTotal += applied;
        }
      }
    }

    // 4. Detect negative amortization / stalled interest-only & record milestones
    let anyPrincipalReduced = false;
    for (const d of activeDebts) {
      if (balances[d.id] === 0 && !milestoneRecorded.has(d.id)) {
        milestoneRecorded.add(d.id);
        payoffMilestones.push({
          debtId: d.id,
          debtName: d.name,
          payoffMonth: billingMonth,
          monthIndex: i + 1,
        });
      }
      if (balances[d.id] > 0) {
        if (monthPaidByDebt[d.id] <= monthInterestByDebt[d.id]) {
          if (d.debtType === "interest_only") {
            interestOnlyStalledSet.add(d.id);
          } else {
            negativeAmortSet.add(d.id);
          }
        } else {
          anyPrincipalReduced = true;
        }
      }
    }

    totalInterest += monthInterestTotal;
    totalPaid += monthPaymentTotal;

    const endTotalBalance = Object.values(balances).reduce((s, v) => s + v, 0);
    timeline.push({
      monthIndex: i + 1,
      billingMonth,
      totalBalance: endTotalBalance,
      totalPayment: monthPaymentTotal,
      totalInterest: monthInterestTotal,
      totalPrincipal: monthPrincipalTotal,
      debtBalances: { ...balances },
    });

    if (!anyPrincipalReduced && endTotalBalance > 0) {
      break;
    }

    if (i === maxMonths - 1 && endTotalBalance > 0) {
      cappedAtMaxMonths = true;
    }
  }

  const finalBalance =
    timeline.length > 0
      ? timeline[timeline.length - 1].totalBalance
      : balanceAfterLumpSum;
  const allPaidOff = finalBalance === 0;

  return {
    strategy: params.strategy,
    monthsToPayoff: allPaidOff ? timeline.length : 0,
    payoffMonth:
      allPaidOff && timeline.length > 0
        ? timeline[timeline.length - 1].billingMonth
        : null,
    totalInterest,
    totalPaid,
    startingTotalBalance,
    balanceAfterLumpSum,
    timeline,
    payoffMilestones,
    negativeAmortizationDebtIds: Array.from(negativeAmortSet),
    interestOnlyStalledDebtIds: Array.from(interestOnlyStalledSet),
    cappedAtMaxMonths,
  };
}

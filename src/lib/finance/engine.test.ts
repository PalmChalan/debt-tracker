import { describe, expect, it } from "vitest";
import {
  computeMonthlyInterest,
  computePaymentSplit,
  computeRequiredMinimum,
  generateProjectedSchedule,
  simulatePortfolioPayoff,
  simulateSingleDebtExcess,
  type DebtCalcInput,
} from "./engine";
import { formatMoney, parseMoneyInput, toMinorUnits } from "./money";

const houseDebt: DebtCalcInput = {
  id: "house",
  name: "House Debt",
  debtType: "reducing_balance",
  originalBalance: toMinorUnits(2_000_000),
  currentBalance: toMinorUnits(1_500_000),
  annualInterestRate: 6.0, // 0.5% monthly -> ฿7,500 interest in month 1
  minimumPaymentType: "fixed",
  minimumPaymentAmount: toMinorUnits(15_000),
  dueDay: 25,
};

const creditCard: DebtCalcInput = {
  id: "cc",
  name: "Credit Card",
  debtType: "credit_card",
  originalBalance: toMinorUnits(100_000),
  currentBalance: toMinorUnits(60_000),
  annualInterestRate: 16.0, // 1.333% monthly -> ฿800 interest in month 1
  minimumPaymentType: "percent_of_balance",
  minimumPaymentAmount: toMinorUnits(1_500), // floor ฿1,500
  minimumPaymentPercent: 8, // 8% of ฿60,000 = ฿4,800
  dueDay: 15,
};

const zeroPlan: DebtCalcInput = {
  id: "zero",
  name: "0% Appliance Installment",
  debtType: "fixed_zero",
  originalBalance: toMinorUnits(30_000),
  currentBalance: toMinorUnits(18_000),
  annualInterestRate: 0,
  minimumPaymentType: "fixed",
  minimumPaymentAmount: toMinorUnits(3_000),
  totalInstallments: 10,
  dueDay: 5,
};

const houseOd: DebtCalcInput = {
  id: "od",
  name: "House OD",
  debtType: "interest_only",
  originalBalance: toMinorUnits(1_000_000),
  currentBalance: toMinorUnits(1_000_000),
  annualInterestRate: 7.2, // 0.6% monthly -> ฿6,000 interest-only minimum
  minimumPaymentType: "fixed",
  minimumPaymentAmount: 0,
  dueDay: 28,
};

describe("money helpers", () => {
  it("converts and formats THB cleanly", () => {
    expect(toMinorUnits(1234.56)).toBe(123456);
    expect(parseMoneyInput("12,500.50")).toBe(1250050);
    expect(formatMoney(1250050, "THB")).toBe("฿12,500.50");
    expect(formatMoney(1250000, "THB", { hideZeroDecimals: true })).toBe(
      "฿12,500"
    );
  });
});

describe("core monthly interest and minimum calculations", () => {
  it("computes reducing-balance monthly interest accurately", () => {
    expect(computeMonthlyInterest(houseDebt.currentBalance, 6.0)).toBe(
      toMinorUnits(7_500)
    );
    expect(computeRequiredMinimum(houseDebt)).toBe(toMinorUnits(15_000));
  });

  it("computes credit card percent-of-balance minimum with floor", () => {
    // 8% of 60,000 = 4,800 > 1,500 floor
    expect(computeRequiredMinimum(creditCard)).toBe(toMinorUnits(4_800));
    // 8% of 10,000 = 800 < 1,500 floor -> should return 1,500
    expect(computeRequiredMinimum(creditCard, toMinorUnits(10_000))).toBe(
      toMinorUnits(1_500)
    );
    // Remaining balance + interest smaller than floor -> caps at payoff
    const tinyBal = toMinorUnits(500);
    const tinyInterest = computeMonthlyInterest(tinyBal, 16);
    expect(computeRequiredMinimum(creditCard, tinyBal)).toBe(
      tinyBal + tinyInterest
    );
  });

  it("computes 0% fixed installment with zero interest", () => {
    expect(computeMonthlyInterest(zeroPlan.currentBalance, 0)).toBe(0);
    expect(computeRequiredMinimum(zeroPlan)).toBe(toMinorUnits(3_000));
  });
});

describe("actual payment splitting (regular + excess + standalone lump sum)", () => {
  it("splits a regular monthly payment with excess above minimum", () => {
    // House debt: min 15,000, interest 7,500 -> paying 20,000 = 7,500 int + 7,500 regular principal + 5,000 extra
    const split = computePaymentSplit(
      houseDebt,
      toMinorUnits(20_000),
      "regular"
    );
    expect(split.interestPortion).toBe(toMinorUnits(7_500));
    expect(split.principalPortion).toBe(toMinorUnits(7_500));
    expect(split.extraPrincipal).toBe(toMinorUnits(5_000));
    expect(split.totalPrincipalPaid).toBe(toMinorUnits(12_500));
    expect(split.balanceAfter).toBe(toMinorUnits(1_487_500));
  });

  it("applies standalone extra lump sum 100% to principal by default", () => {
    const split = computePaymentSplit(
      houseDebt,
      toMinorUnits(50_000),
      "extra_lump_sum"
    );
    expect(split.interestPortion).toBe(0);
    expect(split.principalPortion).toBe(0);
    expect(split.extraPrincipal).toBe(toMinorUnits(50_000));
    expect(split.balanceAfter).toBe(toMinorUnits(1_450_000));
  });

  it("caps overpayment cleanly at payoff amount", () => {
    const split = computePaymentSplit(
      zeroPlan,
      toMinorUnits(25_000),
      "extra_lump_sum"
    );
    expect(split.exceedsPayoff).toBe(true);
    expect(split.totalPaid).toBe(toMinorUnits(18_000));
    expect(split.balanceAfter).toBe(0);
  });
});

describe("installment schedule and per-debt excess simulator", () => {
  it("generates exact 6 remaining installments for 0% plan", () => {
    const schedule = generateProjectedSchedule(zeroPlan, {
      startYearMonth: "2027-01",
    });
    expect(schedule.monthsToPayoff).toBe(6);
    expect(schedule.totalInterest).toBe(0);
    expect(schedule.payoffMonth).toBe("2027-06");
    expect(schedule.rows[5].endingBalance).toBe(0);
  });

  it("flags negative amortization if minimum does not cover monthly interest", () => {
    const badLoan: DebtCalcInput = {
      ...houseDebt,
      minimumPaymentAmount: toMinorUnits(5_000), // less than 7,500 monthly interest
    };
    const schedule = generateProjectedSchedule(badLoan, {
      startYearMonth: "2027-01",
    });
    expect(schedule.negativeAmortization).toBe(true);
    expect(schedule.rows.length).toBe(0);
  });

  it("shows substantial interest and months saved when paying excess on house debt", () => {
    const sim = simulateSingleDebtExcess(houseDebt, {
      oneTimeExtraMinor: toMinorUnits(100_000),
      recurringMonthlyExtraMinor: toMinorUnits(5_000),
      startYearMonth: "2027-01",
    });

    expect(sim.balanceAfterImmediateExtra).toBe(toMinorUnits(1_400_000));
    expect(sim.interestSaved).toBeGreaterThan(toMinorUnits(200_000));
    expect(sim.monthsSaved).toBeGreaterThan(40);
    expect(sim.simulated.monthsToPayoff).toBeLessThan(
      sim.baseline.monthsToPayoff
    );
  });
});

describe("whole-family payoff planner (Minimum vs Avalanche vs Snowball vs Custom)", () => {
  const portfolio = [houseDebt, creditCard, zeroPlan];

  it("Avalanche saves at least as much interest as Snowball and beats Minimum Only", () => {
    const minOnly = simulatePortfolioPayoff(portfolio, {
      extraMonthlyBudgetMinor: 0,
      strategy: "minimum_only",
      startYearMonth: "2027-01",
    });
    const avalanche = simulatePortfolioPayoff(portfolio, {
      extraMonthlyBudgetMinor: toMinorUnits(5_000),
      strategy: "avalanche",
      startYearMonth: "2027-01",
    });
    const snowball = simulatePortfolioPayoff(portfolio, {
      extraMonthlyBudgetMinor: toMinorUnits(5_000),
      strategy: "snowball",
      startYearMonth: "2027-01",
    });

    expect(avalanche.totalInterest).toBeLessThan(minOnly.totalInterest);
    expect(avalanche.monthsToPayoff).toBeLessThan(minOnly.monthsToPayoff);
    expect(avalanche.totalInterest).toBeLessThanOrEqual(snowball.totalInterest);
    // Snowball targets 0% 18k balance first, so zeroPlan finishes very early
    expect(snowball.payoffMilestones[0].debtId).toBe("zero");
    // Avalanche targets 16% credit card first
    expect(avalanche.payoffMilestones.some((m) => m.debtId === "cc")).toBe(
      true
    );
  });

  it("supports custom monthly allocation with rollover", () => {
    const custom = simulatePortfolioPayoff(portfolio, {
      extraMonthlyBudgetMinor: toMinorUnits(5_000),
      strategy: "custom",
      customMonthlyAllocations: {
        cc: toMinorUnits(3_000),
        house: toMinorUnits(2_000),
      },
      rolloverFreedMinimums: true,
      startYearMonth: "2027-01",
    });

    expect(custom.monthsToPayoff).toBeGreaterThan(0);
    expect(custom.payoffMilestones.length).toBe(3);
    expect(custom.timeline[custom.timeline.length - 1].totalBalance).toBe(0);
  });
});

describe("interest-only / House OD support", () => {
  it("calculates monthly minimum purely as accrued interest with 0 principal reduction", () => {
    // 7.2% APR on 1,000,000 = 6,000/month
    expect(computeRequiredMinimum(houseOd)).toBe(toMinorUnits(6_000));

    const minPaymentSplit = computePaymentSplit(
      houseOd,
      toMinorUnits(6_000),
      "regular"
    );
    expect(minPaymentSplit.interestPortion).toBe(toMinorUnits(6_000));
    expect(minPaymentSplit.principalPortion).toBe(0);
    expect(minPaymentSplit.extraPrincipal).toBe(0);
    expect(minPaymentSplit.balanceAfter).toBe(toMinorUnits(1_000_000));
  });

  it("applies any payment above interest directly to principal", () => {
    const split = computePaymentSplit(
      houseOd,
      toMinorUnits(16_000),
      "regular"
    );
    expect(split.interestPortion).toBe(toMinorUnits(6_000));
    expect(split.principalPortion).toBe(0);
    expect(split.extraPrincipal).toBe(toMinorUnits(10_000));
    expect(split.balanceAfter).toBe(toMinorUnits(990_000));
  });

  it("flags interestOnlyNoPrincipal on baseline, lowers monthly interest on lump sum, and amortizes with recurring extra", () => {
    const simLump = simulateSingleDebtExcess(houseOd, {
      oneTimeExtraMinor: toMinorUnits(100_000),
      recurringMonthlyExtraMinor: 0,
      startYearMonth: "2027-01",
    });
    expect(simLump.baseline.interestOnlyNoPrincipal).toBe(true);
    expect(simLump.baseline.negativeAmortization).toBe(false);
    expect(simLump.balanceAfterImmediateExtra).toBe(toMinorUnits(900_000));
    expect(simLump.monthlyInterestBefore).toBe(toMinorUnits(6_000));
    expect(simLump.monthlyInterestAfter).toBe(toMinorUnits(5_400));
    expect(simLump.monthlyInterestSaved).toBe(toMinorUnits(600));

    const simRecurring = simulateSingleDebtExcess(houseOd, {
      oneTimeExtraMinor: 0,
      recurringMonthlyExtraMinor: toMinorUnits(20_000),
      startYearMonth: "2027-01",
    });
    expect(simRecurring.simulated.interestOnlyNoPrincipal).toBe(false);
    expect(simRecurring.simulated.monthsToPayoff).toBe(50); // 1,000,000 / 20,000 = 50 months exact
    expect(simRecurring.simulated.rows[49].endingBalance).toBe(0);
    // Interest drops every month as principal drops
    expect(simRecurring.simulated.rows[1].interest).toBeLessThan(
      simRecurring.simulated.rows[0].interest
    );
  });

  it("handles OD cleanly in whole-family planner (stalls on minimum_only, pays off under avalanche)", () => {
    const minOnly = simulatePortfolioPayoff([houseOd, zeroPlan], {
      extraMonthlyBudgetMinor: 0,
      strategy: "minimum_only",
      startYearMonth: "2027-01",
    });
    expect(minOnly.payoffMonth).toBeNull();
    expect(minOnly.interestOnlyStalledDebtIds).toContain("od");
    expect(minOnly.payoffMilestones.map((m) => m.debtId)).toContain("zero");

    const avalanche = simulatePortfolioPayoff([houseOd, zeroPlan], {
      extraMonthlyBudgetMinor: toMinorUnits(10_000),
      strategy: "avalanche",
      startYearMonth: "2027-01",
    });
    expect(avalanche.payoffMonth).not.toBeNull();
    expect(avalanche.monthsToPayoff).toBeGreaterThan(0);
    expect(avalanche.payoffMilestones.length).toBe(2);
  });
});

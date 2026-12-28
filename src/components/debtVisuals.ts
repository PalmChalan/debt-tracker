import type { DebtType } from "@/db/schema";

export interface DebtTypeVisual {
  type: DebtType;
  accentColor: string;
  softBg: string;
  textColor: string;
  rimGradient: string;
  cardTint: string;
  barHex: string;
}

export const DEBT_TYPE_VISUALS: Record<DebtType, DebtTypeVisual> = {
  reducing_balance: {
    type: "reducing_balance",
    accentColor: "var(--accent)",
    softBg: "var(--accent-soft)",
    textColor: "var(--accent-text)",
    rimGradient:
      "linear-gradient(90deg, rgba(79,124,255,0.95) 0%, rgba(56,189,248,0.65) 100%)",
    cardTint:
      "radial-gradient(90% 80% at 100% 0%, rgba(79,124,255,0.11) 0%, transparent 65%)",
    barHex: "#4f7cff",
  },
  credit_card: {
    type: "credit_card",
    accentColor: "var(--iris)",
    softBg: "var(--iris-soft)",
    textColor: "var(--iris-text)",
    rimGradient:
      "linear-gradient(90deg, rgba(129,140,248,0.95) 0%, rgba(192,132,252,0.7) 100%)",
    cardTint:
      "radial-gradient(90% 80% at 100% 0%, rgba(129,140,248,0.13) 0%, transparent 65%)",
    barHex: "#818cf8",
  },
  fixed_zero: {
    type: "fixed_zero",
    accentColor: "var(--mint)",
    softBg: "var(--mint-soft)",
    textColor: "var(--mint-text)",
    rimGradient:
      "linear-gradient(90deg, rgba(45,212,168,0.95) 0%, rgba(52,211,153,0.65) 100%)",
    cardTint:
      "radial-gradient(90% 80% at 100% 0%, rgba(45,212,168,0.11) 0%, transparent 65%)",
    barHex: "#2dd4a8",
  },
  interest_only: {
    type: "interest_only",
    accentColor: "var(--warn)",
    softBg: "var(--warn-soft)",
    textColor: "var(--warn)",
    rimGradient:
      "linear-gradient(90deg, rgba(245,158,11,0.95) 0%, rgba(251,113,133,0.75) 100%)",
    cardTint:
      "radial-gradient(90% 80% at 100% 0%, rgba(245,158,11,0.12) 0%, transparent 65%)",
    barHex: "#f59e0b",
  },
};

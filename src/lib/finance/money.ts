import type { Language } from "@/db/schema";

export interface CurrencyConfig {
  code: string;
  symbol: string;
  nameEn: string;
  nameTh: string;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: "THB", symbol: "฿", nameEn: "Thai Baht", nameTh: "บาทไทย", decimals: 2 },
  { code: "USD", symbol: "$", nameEn: "US Dollar", nameTh: "ดอลลาร์สหรัฐ", decimals: 2 },
  { code: "EUR", symbol: "€", nameEn: "Euro", nameTh: "ยูโร", decimals: 2 },
  { code: "GBP", symbol: "£", nameEn: "British Pound", nameTh: "ปอนด์สเตอร์ลิง", decimals: 2 },
  { code: "SGD", symbol: "S$", nameEn: "Singapore Dollar", nameTh: "ดอลลาร์สิงคโปร์", decimals: 2 },
  { code: "JPY", symbol: "¥", nameEn: "Japanese Yen", nameTh: "เยนญี่ปุ่น", decimals: 0 },
  { code: "VND", symbol: "₫", nameEn: "Vietnamese Dong", nameTh: "ดองเวียดนาม", decimals: 0 },
  { code: "IDR", symbol: "Rp", nameEn: "Indonesian Rupiah", nameTh: "รูเปียห์อินโดนีเซีย", decimals: 0 },
];

export function getCurrencyConfig(code: string): CurrencyConfig {
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0]
  );
}

/** Convert major unit number (e.g., 1250.5) to integer minor units (125050). */
export function toMinorUnits(major: number): number {
  if (!Number.isFinite(major)) return 0;
  return Math.round(major * 100);
}

/** Convert integer minor units (125050) to major unit number (1250.5). */
export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return minor / 100;
}

/** Parse a user-typed money string like "12,500.50" into integer minor units. */
export function parseMoneyInput(raw: string | number): number {
  if (typeof raw === "number") return toMinorUnits(raw);
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return 0;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? toMinorUnits(num) : 0;
}

export function formatMoney(
  minorUnits: number,
  currencyCode = "THB",
  options?: {
    compact?: boolean;
    hideZeroDecimals?: boolean;
    signed?: boolean;
  }
): string {
  const cfg = getCurrencyConfig(currencyCode);
  const major = fromMinorUnits(minorUnits);
  const absMajor = Math.abs(major);
  const sign =
    minorUnits < 0 ? "-" : options?.signed && minorUnits > 0 ? "+" : "";

  if (options?.compact && absMajor >= 1_000_000) {
    return `${sign}${cfg.symbol}${(absMajor / 1_000_000).toFixed(2)}M`;
  }
  if (options?.compact && absMajor >= 100_000) {
    return `${sign}${cfg.symbol}${(absMajor / 1_000).toFixed(1)}k`;
  }

  const isWhole = Math.abs(minorUnits) % 100 === 0;
  const maxFrac = cfg.decimals === 0 ? 0 : options?.hideZeroDecimals && isWhole ? 0 : 2;
  const minFrac = cfg.decimals === 0 ? 0 : options?.hideZeroDecimals && isWhole ? 0 : 2;

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(absMajor);

  return `${sign}${cfg.symbol}${formatted}`;
}

export function getCurrentYearMonth(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getTodayIso(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addMonths(yearMonth: string, count: number): string {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10) - 1;
  const total = y * 12 + m + count;
  const nextY = Math.floor(total / 12);
  const nextM = (total % 12) + 1;
  return `${nextY}-${String(nextM).padStart(2, "0")}`;
}

export function clampDueDate(yearMonth: string, dueDay: number | null | undefined): string {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10);
  const lastDay = new Date(y, m, 0).getDate();
  const clamped = Math.max(1, Math.min(lastDay, dueDay ?? lastDay));
  return `${yearMonth}-${String(clamped).padStart(2, "0")}`;
}

export function formatMonthLabel(yearMonth: string | null, language: Language = "en"): string {
  if (!yearMonth) return "—";
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10) - 1;
  if (!Number.isFinite(y) || !Number.isFinite(m)) return yearMonth;
  const date = new Date(y, m, 1);
  const locale = language === "th" ? "th-TH-u-ca-gregory" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatIsoDate(isoDate: string | null | undefined, language: Language = "en"): string {
  if (!isoDate) return "—";
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10) - 1;
  const d = Number.parseInt(dStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return isoDate;
  }
  const date = new Date(y, m, d);
  const locale = language === "th" ? "th-TH-u-ca-gregory" : "en-US";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

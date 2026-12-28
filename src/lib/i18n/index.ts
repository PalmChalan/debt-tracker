import type { Language } from "@/db/schema";
import { en } from "./en";
import { th } from "./th";

export type Dictionary = typeof en | typeof th;

export function getDictionary(language: Language): Dictionary {
  return language === "th" ? th : en;
}

export function formatDurationMonths(months: number, language: Language): string {
  if (months <= 0) return language === "th" ? "0 เดือน" : "0 months";
  const yrs = Math.floor(months / 12);
  const rem = months % 12;
  if (language === "th") {
    if (yrs > 0 && rem > 0) return `${yrs} ปี ${rem} เดือน`;
    if (yrs > 0) return `${yrs} ปี`;
    return `${rem} เดือน`;
  }
  if (yrs > 0 && rem > 0) {
    return `${yrs} yr${yrs > 1 ? "s" : ""} ${rem} mo`;
  }
  if (yrs > 0) {
    return `${yrs} yr${yrs > 1 ? "s" : ""}`;
  }
  return `${rem} month${rem > 1 ? "s" : ""}`;
}

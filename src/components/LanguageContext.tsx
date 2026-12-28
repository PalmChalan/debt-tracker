"use client";

import { createContext, useContext } from "react";
import type { Language } from "@/db/schema";

export const LanguageContext = createContext<Language | null>(null);

/**
 * Returns the live optimistic language from AppShell so toggling EN / ไทย
 * updates <main> instantaneously without waiting for a full route reload.
 */
export function useAppLanguage(fallback: Language): Language {
  const ctx = useContext(LanguageContext);
  return ctx ?? fallback;
}

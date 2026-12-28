"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  Calculator,
  CreditCard,
  Languages,
  LayoutDashboard,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  WalletCards,
} from "lucide-react";
import type { AppSettingsRow, Language, ThemeMode } from "@/db/schema";
import { LanguageContext } from "@/components/LanguageContext";
import { SPRING_INDICATOR } from "@/components/MotionPrimitives";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ToastProvider, useToast } from "@/components/ToastProvider";
import { updateSettingsAction } from "@/lib/actions/settings";
import { getDictionary } from "@/lib/i18n";
import { cn } from "@/lib/utils";

function AppShellInner({
  settings,
  children,
}: {
  settings: AppSettingsRow;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const [, startTransition] = useTransition();
  const [savingLang, setSavingLang] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const langRequestRef = useRef(0);
  const themeRequestRef = useRef(0);
  const [language, setLanguage] = useState<Language>(settings.language);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [resolvedDark, setResolvedDark] = useState(settings.theme === "dark");

  useEffect(() => {
    setLanguage(settings.language);
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  useEffect(() => {
    setTheme(settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = (mode: ThemeMode) => {
      if (mode === "dark") {
        root.classList.add("dark");
        setResolvedDark(true);
      } else if (mode === "light") {
        root.classList.remove("dark");
        setResolvedDark(false);
      } else {
        const prefersDark = media.matches;
        root.classList.toggle("dark", prefersDark);
        setResolvedDark(prefersDark);
      }
    };
    apply(theme);
    if (theme !== "system") return;
    const onMediaChange = (e: MediaQueryListEvent) => {
      root.classList.toggle("dark", e.matches);
      setResolvedDark(e.matches);
    };
    media.addEventListener("change", onMediaChange);
    return () => media.removeEventListener("change", onMediaChange);
  }, [theme]);

  const t = getDictionary(language);

  const navItems = [
    { href: "/", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/debts", label: t.nav.debts, icon: CreditCard },
    { href: "/planner", label: t.nav.planner, icon: Calculator },
    { href: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const handleSetLanguage = async (next: Language) => {
    if (savingLang || next === language) return;
    const prev = language;
    const reqId = ++langRequestRef.current;
    setLanguage(next);
    document.documentElement.lang = next;
    setSavingLang(true);
    try {
      await updateSettingsAction({ language: next });
      if (langRequestRef.current === reqId) {
        startTransition(() => {
          router.refresh();
        });
      }
    } catch {
      if (langRequestRef.current === reqId) {
        setLanguage(prev);
        document.documentElement.lang = prev;
        showToast({
          tone: "error",
          message:
            prev === "th"
              ? "ไม่สามารถเปลี่ยนภาษาได้"
              : "Could not save language preference.",
        });
      }
    } finally {
      if (langRequestRef.current === reqId) {
        setSavingLang(false);
      }
    }
  };

  const handleToggleLanguage = () => {
    void handleSetLanguage(language === "en" ? "th" : "en");
  };

  const handleSetTheme = async (next: "light" | "dark") => {
    if (savingTheme) return;
    if ((next === "dark" && resolvedDark) || (next === "light" && !resolvedDark)) {
      return;
    }
    const prev = theme;
    const reqId = ++themeRequestRef.current;
    setTheme(next);
    setSavingTheme(true);
    try {
      await updateSettingsAction({ theme: next });
      if (themeRequestRef.current === reqId) {
        startTransition(() => {
          router.refresh();
        });
      }
    } catch {
      if (themeRequestRef.current === reqId) {
        setTheme(prev);
        showToast({
          tone: "error",
          message:
            language === "th"
              ? "ไม่สามารถบันทึกธีมสีได้"
              : "Could not save theme preference.",
        });
      }
    } finally {
      if (themeRequestRef.current === reqId) {
        setSavingTheme(false);
      }
    }
  };

  const handleToggleTheme = () => {
    void handleSetTheme(resolvedDark ? "light" : "dark");
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-xl focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold"
        style={{
          backgroundColor: "var(--accent-solid)",
          color: "#ffffff",
        }}
      >
        {t.common.skipToContent}
      </a>

      {/* Desktop Left Rail Sidebar */}
      <aside
        className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <div className="flex flex-1 flex-col px-4 py-5">
          {/* Brand */}
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-[var(--text-primary)] no-underline group"
          >
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg, var(--accent-solid) 0%, var(--mint) 100%)",
                boxShadow: "0 8px 18px -6px rgba(79, 124, 255, 0.55)",
              }}
            >
              <WalletCards className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="font-display truncate text-sm font-bold leading-tight">
                {t.appName}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                {language === "th" ? "วางแผนปลดหนี้" : "Debt Freedom"}
              </div>
            </div>
          </Link>

          {/* Primary Navigation */}
          <nav
            className="mt-7 flex flex-col gap-1"
            aria-label={t.a11y.primaryNav}
          >
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "pressable relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold no-underline",
                    active
                      ? "text-[var(--accent-text)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-bg"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-xl"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        boxShadow:
                          "inset 0 0 0 1px rgba(79, 124, 255, 0.22)",
                      }}
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-bar"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-2.5 bottom-2.5 z-10 w-1 rounded-r-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  <Icon
                    className="relative z-10 h-[18px] w-[18px] shrink-0"
                    strokeWidth={active ? 2.15 : 1.75}
                    aria-hidden="true"
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Bottom Controls Dock */}
          <div className="mt-auto space-y-3 pt-6">
            <div
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] text-[var(--text-muted)]"
              style={{ backgroundColor: "var(--bg-subtle)" }}
            >
              <ShieldCheck
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--mint)" }}
                aria-hidden="true"
              />
              <span className="truncate">
                {language === "th"
                  ? "ข้อมูลเก็บในเครื่อง 100%"
                  : "Local-first · Private"}
              </span>
            </div>

            <div
              className="space-y-2 border-t pt-3"
              style={{ borderColor: "var(--border-hairline)" }}
            >
              {/* Synced Segmented Language Control */}
              <SegmentedControl
                value={language}
                onChange={(next) => void handleSetLanguage(next)}
                disabled={savingLang}
                size="sm"
                fullWidth
                ariaLabel={t.settings.languageLabel}
                options={[
                  { value: "en", label: "EN" },
                  { value: "th", label: "ไทย" },
                ]}
              />

              {/* Synced Segmented Theme Control */}
              <SegmentedControl
                value={resolvedDark ? "dark" : "light"}
                onChange={(next) => void handleSetTheme(next)}
                disabled={savingTheme}
                size="sm"
                fullWidth
                ariaLabel={t.settings.themeLabel}
                options={[
                  {
                    value: "light",
                    label: (
                      <>
                        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{language === "th" ? "สว่าง" : "Light"}</span>
                      </>
                    ),
                  },
                  {
                    value: "dark",
                    label: (
                      <>
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{language === "th" ? "มืด" : "Dark"}</span>
                      </>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Compact Top Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md lg:hidden"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-sidebar) 86%, transparent)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2 text-[var(--text-primary)] no-underline"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
              style={{
                background:
                  "linear-gradient(135deg, var(--accent-solid) 0%, var(--mint) 100%)",
              }}
            >
              <WalletCards className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="font-display truncate text-[15px] sm:text-base font-bold">
              {t.appName}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleLanguage}
              disabled={savingLang}
              aria-label={
                language === "en" ? t.a11y.switchToThai : t.a11y.switchToEnglish
              }
              className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-subtle)] disabled:opacity-60"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              <Languages
                className="h-3.5 w-3.5 text-[var(--accent)]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <span
                className={cn(
                  language === "en"
                    ? "text-[var(--accent-text)]"
                    : "text-[var(--text-muted)]"
                )}
              >
                EN
              </span>
              <span className="text-[var(--border-strong)]" aria-hidden="true">
                /
              </span>
              <span
                className={cn(
                  language === "th"
                    ? "text-[var(--accent-text)]"
                    : "text-[var(--text-muted)]"
                )}
              >
                ไทย
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              disabled={savingTheme}
              aria-label={
                resolvedDark ? t.a11y.switchToLight : t.a11y.switchToDark
              }
              className="pressable inline-flex h-11 w-11 items-center justify-center rounded-xl border cursor-pointer hover:bg-[var(--bg-subtle)] disabled:opacity-60"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-secondary)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              {resolvedDark ? (
                <Sun className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <LanguageContext.Provider value={language}>
        <main
          id="main-content"
          className="w-full flex-1 min-w-0 px-4 pt-6 pb-24 sm:px-6 lg:px-10 lg:py-8"
        >
          <div className="mx-auto w-full max-w-[1120px]">{children}</div>
        </main>
      </LanguageContext.Provider>

      {/* Mobile / Tablet Bottom Tab Bar */}
      <nav
        aria-label={t.a11y.mobilePrimaryNav}
        className="fixed bottom-0 inset-x-0 z-30 flex lg:hidden items-stretch justify-around border-t backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        style={{
          backgroundColor:
            "color-mix(in srgb, var(--bg-sidebar) 92%, transparent)",
          borderColor: "var(--border-hairline)",
        }}
      >
        {navItems.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "pressable flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold no-underline",
                active
                  ? "text-[var(--accent-text)]"
                  : "text-[var(--text-muted)]"
              )}
            >
              <span className="relative flex h-7 w-11 items-center justify-center rounded-full">
                {active && (
                  <motion.span
                    layoutId="mobile-tab-pill"
                    transition={SPRING_INDICATOR}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{ backgroundColor: "var(--accent-soft)" }}
                  />
                )}
                <Icon
                  className="relative z-10 h-4 w-4"
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppShell({
  settings,
  children,
}: {
  settings: AppSettingsRow;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <AppShellInner settings={settings}>{children}</AppShellInner>
      </ToastProvider>
    </MotionConfig>
  );
}

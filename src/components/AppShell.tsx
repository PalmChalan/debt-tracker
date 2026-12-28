"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  BookOpen,
  Calculator,
  CreditCard,
  Languages,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import type { AppSettingsRow, Language, ThemeMode } from "@/db/schema";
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

  const handleToggleLanguage = async () => {
    if (savingLang) return;
    const prev = language;
    const next: Language = language === "en" ? "th" : "en";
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

  const handleToggleTheme = async () => {
    if (savingTheme) return;
    const prev = theme;
    const next: ThemeMode = resolvedDark ? "light" : "dark";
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

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:text-sm focus:font-semibold"
        style={{
          backgroundColor: "var(--accent-solid)",
          color: "#ffffff",
        }}
      >
        {t.common.skipToContent}
      </a>

      <header
        className="sticky top-0 z-30 border-b"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-hairline)",
        }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-8">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 text-[var(--text-primary)] no-underline group"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--accent-text)",
                }}
              >
                <BookOpen className="h-4 w-4" strokeWidth={1.85} />
              </span>
              <span className="font-editorial truncate text-base font-semibold tracking-tight sm:text-lg">
                {t.appName}
              </span>
            </Link>

            <nav
              className="hidden md:flex items-center gap-1"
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
                      "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleLanguage}
              disabled={savingLang}
              aria-label={
                language === "en" ? t.a11y.switchToThai : t.a11y.switchToEnglish
              }
              className="inline-flex min-h-11 md:min-h-10 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer hover:bg-[var(--bg-subtle)] disabled:opacity-60"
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
              className="inline-flex h-11 w-11 md:h-10 md:w-10 items-center justify-center rounded-md border transition-colors cursor-pointer hover:bg-[var(--bg-subtle)] disabled:opacity-60"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-secondary)",
                backgroundColor: "var(--bg-surface)",
              }}
            >
              {resolvedDark ? (
                <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 sm:pt-8 md:pb-12"
      >
        {children}
      </main>

      {/* True bottom tab bar on mobile (thumb-zone, >=44px touch targets) */}
      <nav
        aria-label={t.a11y.mobilePrimaryNav}
        className="fixed bottom-0 inset-x-0 z-30 flex md:hidden items-stretch justify-around border-t pb-[env(safe-area-inset-bottom)]"
        style={{
          backgroundColor: "var(--bg-surface)",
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
                "flex min-h-13 flex-1 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-medium transition-colors",
                active
                  ? "text-[var(--accent-text)]"
                  : "text-[var(--text-secondary)]"
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
              <span>{item.label}</span>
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
    <ToastProvider>
      <AppShellInner settings={settings}>{children}</AppShellInner>
    </ToastProvider>
  );
}

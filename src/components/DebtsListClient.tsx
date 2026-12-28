"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Edit3,
  Flame,
  Landmark,
  Percent,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  AppSettingsRow,
  DebtRow,
  DebtType,
  FamilyMemberRow,
} from "@/db/schema";
import { ActionMenu } from "@/components/ActionMenu";
import { DebtFormModal } from "@/components/DebtFormModal";
import { LogPaymentModal } from "@/components/LogPaymentModal";
import { MemberBadge } from "@/components/MemberBadge";
import { ConfirmDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";
import { DEBT_TYPE_VISUALS } from "@/components/debtVisuals";
import { deleteDebtAction, markDebtStatusAction } from "@/lib/actions/debts";
import {
  computeMonthlyInterest,
  computeRequiredMinimum,
  generateProjectedSchedule,
} from "@/lib/finance/engine";
import { formatMoney } from "@/lib/finance/money";
import { getDictionary } from "@/lib/i18n";

type SortKey =
  | "newest"
  | "highestBalance"
  | "highestApr"
  | "highestInterest"
  | "dueDay";

function DebtCardIcon({ debtType }: { debtType: DebtType }) {
  switch (debtType) {
    case "credit_card":
      return <CreditCard className="h-4 w-4" aria-hidden="true" />;
    case "fixed_zero":
      return <Percent className="h-4 w-4" aria-hidden="true" />;
    case "interest_only":
      return <Flame className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Landmark className="h-4 w-4" aria-hidden="true" />;
  }
}

export function DebtsListClient({
  settings,
  members,
  debts,
}: {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
  debts: DebtRow[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<"active" | "paid_off">("active");
  const [memberFilter, setMemberFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortKey>("newest");
  const [search, setSearch] = useState("");
  const activeTabId = useId();
  const paidOffTabId = useId();
  const panelId = useId();

  const [formModal, setFormModal] = useState<{
    open: boolean;
    editing: DebtRow | null;
  }>({ open: false, editing: null });
  const [payModal, setPayModal] = useState<{
    open: boolean;
    debt: DebtRow | null;
    kind: "regular" | "extra_lump_sum";
  }>({ open: false, debt: null, kind: "regular" });
  const [deleteTarget, setDeleteTarget] = useState<DebtRow | null>(null);
  const [paidOffTarget, setPaidOffTarget] = useState<DebtRow | null>(null);

  const searchId = useId();
  const memberFilterId = useId();
  const sortId = useId();

  const lang = settings.language;
  const currency = settings.currencyCode;
  const t = getDictionary(lang);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const hasUnassigned = useMemo(() => debts.some((d) => !d.ownerId), [debts]);
  const activeCount = debts.filter((d) => d.status === "active").length;
  const paidOffCount = debts.filter((d) => d.status === "paid_off").length;
  const hasActiveFilters = Boolean(
    search.trim() || memberFilter !== "all" || sortBy !== "newest"
  );

  const visibleDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = debts.filter((d) => {
      if (d.status !== tab) return false;
      if (memberFilter === "unassigned") {
        if (d.ownerId) return false;
      } else if (memberFilter !== "all" && d.ownerId !== memberFilter) {
        return false;
      }
      if (q) {
        const hay = `${d.name} ${d.lender ?? ""} ${d.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "highestBalance":
          return b.currentBalance - a.currentBalance;
        case "highestApr":
          return b.annualInterestRate - a.annualInterestRate;
        case "highestInterest": {
          const intA =
            a.debtType === "fixed_zero"
              ? 0
              : computeMonthlyInterest(a.currentBalance, a.annualInterestRate);
          const intB =
            b.debtType === "fixed_zero"
              ? 0
              : computeMonthlyInterest(b.currentBalance, b.annualInterestRate);
          return intB - intA;
        }
        case "dueDay":
          return (a.dueDay ?? 99) - (b.dueDay ?? 99);
        default:
          return b.createdAt.getTime() - a.createdAt.getTime();
      }
    });
  }, [debts, tab, memberFilter, search, sortBy]);

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      try {
        await deleteDebtAction(target.id);
        setDeleteTarget(null);
        showToast({
          tone: "info",
          message:
            lang === "th"
              ? `ลบ "${target.name}" แล้ว`
              : `Deleted "${target.name}"`,
        });
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message: err instanceof Error ? err.message : t.common.genericError,
        });
      }
    });
  };

  const executeStatusChange = (debt: DebtRow, next: "active" | "paid_off") => {
    startTransition(async () => {
      try {
        await markDebtStatusAction(debt.id, next);
        setPaidOffTarget(null);
        showToast({
          tone: "success",
          message:
            next === "paid_off"
              ? lang === "th"
                ? `ปิดยอดหนี้ "${debt.name}" เรียบร้อยแล้ว`
                : `Marked "${debt.name}" as Paid Off`
              : lang === "th"
                ? `เปิดสถานะ "${debt.name}" ใหม่แล้ว`
                : `Reopened "${debt.name}"`,
        });
        router.refresh();
      } catch (err) {
        showToast({
          tone: "error",
          message: err instanceof Error ? err.message : t.common.genericError,
        });
      }
    });
  };

  const handleRequestToggleStatus = (debt: DebtRow) => {
    if (debt.status === "active" && debt.currentBalance > 0) {
      setPaidOffTarget(debt);
    } else {
      executeStatusChange(
        debt,
        debt.status === "active" ? "paid_off" : "active"
      );
    }
  };

  const clearFilters = () => {
    setSearch("");
    setMemberFilter("all");
    setSortBy("newest");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            {t.debts.title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.debts.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFormModal({ open: true, editing: null })}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t.common.addDebt}
        </button>
      </div>

      {/* Tabs + Search / Filter / Sort Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label={t.debts.title}
          onKeyDown={(e) => {
            if (
              e.key === "ArrowRight" ||
              e.key === "ArrowLeft" ||
              e.key === "Home" ||
              e.key === "End"
            ) {
              e.preventDefault();
              const next =
                e.key === "Home"
                  ? "active"
                  : e.key === "End"
                    ? "paid_off"
                    : tab === "active"
                      ? "paid_off"
                      : "active";
              setTab(next);
              document
                .getElementById(next === "active" ? activeTabId : paidOffTabId)
                ?.focus();
            }
          }}
          className="inline-flex rounded-xl p-1 self-start border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
          }}
        >
          <button
            id={activeTabId}
            type="button"
            role="tab"
            aria-selected={tab === "active"}
            aria-controls={panelId}
            tabIndex={tab === "active" ? 0 : -1}
            onClick={() => setTab("active")}
            className="min-h-10 md:min-h-9 rounded-lg px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer"
            style={{
              backgroundColor:
                tab === "active" ? "var(--bg-surface)" : "transparent",
              color:
                tab === "active"
                  ? "var(--text-primary)"
                  : "var(--text-secondary)",
              boxShadow:
                tab === "active" ? "0 1px 4px rgba(0,0,0,0.16)" : "none",
            }}
          >
            {t.debts.activeTab} ({activeCount})
          </button>
          <button
            id={paidOffTabId}
            type="button"
            role="tab"
            aria-selected={tab === "paid_off"}
            aria-controls={panelId}
            tabIndex={tab === "paid_off" ? 0 : -1}
            onClick={() => setTab("paid_off")}
            className="min-h-10 md:min-h-9 rounded-lg px-4 py-1.5 text-sm font-semibold transition-all cursor-pointer"
            style={{
              backgroundColor:
                tab === "paid_off" ? "var(--bg-surface)" : "transparent",
              color:
                tab === "paid_off"
                  ? "var(--mint-text)"
                  : "var(--text-secondary)",
              boxShadow:
                tab === "paid_off" ? "0 1px 4px rgba(0,0,0,0.16)" : "none",
            }}
          >
            {t.debts.paidOffTab} ({paidOffCount})
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-56">
            <label htmlFor={searchId} className="sr-only">
              {t.common.search}
            </label>
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              id={searchId}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="input-field !pl-10"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <div>
              <label htmlFor={memberFilterId} className="sr-only">
                {t.debts.owner}
              </label>
              <select
                id={memberFilterId}
                value={memberFilter}
                onChange={(e) => setMemberFilter(e.target.value)}
                className="input-field sm:!w-auto"
              >
                <option value="all">{t.common.allFamily}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                {hasUnassigned && (
                  <option value="unassigned">{t.common.unassigned}</option>
                )}
              </select>
            </div>

            <div>
              <label htmlFor={sortId} className="sr-only">
                {t.common.sortBy}
              </label>
              <select
                id={sortId}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="input-field sm:!w-auto"
              >
                <option value="newest">{t.debts.sortOptions.newest}</option>
                <option value="highestBalance">
                  {t.debts.sortOptions.highestBalance}
                </option>
                <option value="highestApr">
                  {t.debts.sortOptions.highestApr}
                </option>
                <option value="highestInterest">
                  {t.debts.sortOptions.highestInterest}
                </option>
                <option value="dueDay">{t.debts.sortOptions.dueDay}</option>
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="btn-secondary !px-3 !text-xs self-start sm:self-auto"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t.common.clearFilters}
            </button>
          )}
        </div>
      </div>

      {/* Wallet Card Gallery */}
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={tab === "active" ? activeTabId : paidOffTabId}
      >
        {visibleDebts.length === 0 ? (
          <div className="ledger-sheet p-12 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {tab === "active"
                ? activeCount === 0
                  ? t.debts.noActiveDebtsEmpty
                  : t.debts.noActiveDebts
                : t.debts.noPaidOffDebts}
            </p>
            {tab === "active" && activeCount === 0 ? (
              <button
                type="button"
                onClick={() => setFormModal({ open: true, editing: null })}
                className="btn-primary !text-xs"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t.common.addDebt}
              </button>
            ) : (
              hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="btn-secondary !text-xs"
                >
                  {t.common.clearFilters}
                </button>
              )
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {visibleDebts.map((debt) => {
              const owner = debt.ownerId ? memberMap.get(debt.ownerId) : null;
              const minPay = computeRequiredMinimum(debt);
              const monthlyInt =
                debt.debtType === "fixed_zero"
                  ? 0
                  : computeMonthlyInterest(
                      debt.currentBalance,
                      debt.annualInterestRate
                    );
              const schedule = generateProjectedSchedule(debt);
              const paidPct =
                debt.originalBalance > 0
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        Math.round(
                          ((debt.originalBalance - debt.currentBalance) /
                            debt.originalBalance) *
                            100
                        )
                      )
                    )
                  : 0;
              const visual = DEBT_TYPE_VISUALS[debt.debtType];

              return (
                <article
                  key={debt.id}
                  className="wallet-card flex flex-col justify-between"
                  style={{ backgroundImage: visual.cardTint }}
                >
                  {/* Top Material Rim */}
                  <div
                    className="h-1 w-full"
                    style={{ background: visual.rimGradient }}
                    aria-hidden="true"
                  />

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6 space-y-5">
                    {/* Card Header: Type Chip + Title + APR Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: visual.softBg,
                            color: visual.textColor,
                          }}
                        >
                          <DebtCardIcon debtType={debt.debtType} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/debts/${debt.id}`}
                            className="font-display text-lg font-bold leading-snug hover:underline block truncate"
                          >
                            {debt.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <MemberBadge
                              member={owner}
                              fallbackLabel={t.common.unassigned}
                            />
                            <span className="truncate">
                              {t.categories[debt.category]}
                              {debt.lender ? ` · ${debt.lender}` : ""}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums"
                          style={{
                            backgroundColor: visual.softBg,
                            color: visual.textColor,
                          }}
                        >
                          {debt.annualInterestRate.toFixed(2)}% {t.common.apr}
                        </span>
                        {debt.dueDay && debt.status === "active" && (
                          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {t.dashboard.dueDayLabel} {debt.dueDay}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Focal Remaining Balance + Telemetry Strip */}
                    <div className="space-y-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-[var(--text-muted)]">
                            {t.debts.remaining}
                          </div>
                          <div className="font-display mt-0.5 text-2xl sm:text-3xl font-extrabold tabular-nums">
                            {formatMoney(debt.currentBalance, currency)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-[var(--text-muted)]">
                            {t.debts.installmentsLeft}
                          </div>
                          <div className="mt-0.5 text-sm font-bold tabular-nums">
                            {debt.status === "paid_off" ? (
                              <span style={{ color: "var(--mint-text)" }}>
                                {t.common.paidOff}
                              </span>
                            ) : schedule.interestOnlyNoPrincipal ? (
                              <span style={{ color: "var(--warn)" }}>
                                {t.dashboard.interestOnlyShort}
                              </span>
                            ) : schedule.negativeAmortization ? (
                              "—"
                            ) : (
                              `${schedule.monthsToPayoff} ${t.common.months}`
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mini Telemetry Pill Row */}
                      <div className="grid grid-cols-2 gap-2.5 rounded-xl p-3 bg-[var(--bg-subtle)] tabular-nums">
                        <div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {t.debts.monthlyMin}
                          </div>
                          <div className="mt-0.5 text-sm font-bold">
                            {formatMoney(minPay, currency)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {t.debts.monthlyInterest}
                          </div>
                          <div
                            className="mt-0.5 text-sm font-bold"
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

                      {schedule.interestOnlyNoPrincipal &&
                        debt.status === "active" && (
                          <p
                            className="rounded-lg px-3 py-2 text-xs font-medium"
                            style={{
                              backgroundColor: "var(--warn-soft)",
                              color: "var(--warn)",
                            }}
                          >
                            {t.dashboard.interestOnlyNotice}
                          </p>
                        )}

                      {/* Payoff Progress Meter */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-[var(--text-muted)]">
                            {t.debtTypes[debt.debtType].split(" (")[0]}
                          </span>
                          <span
                            className="font-bold"
                            style={{
                              color:
                                paidPct > 0
                                  ? "var(--mint-text)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {paidPct}% {lang === "th" ? "ชำระแล้ว" : "cleared"}
                          </span>
                        </div>
                        <div
                          className="h-2 w-full overflow-hidden rounded-full"
                          style={{ backgroundColor: "var(--bg-subtle)" }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${paidPct}%`,
                              background:
                                "linear-gradient(90deg, var(--accent) 0%, var(--mint) 100%)",
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      className="flex items-center justify-between gap-2 border-t pt-4"
                      style={{ borderColor: "var(--border-hairline)" }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {debt.status === "active" && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayModal({
                                open: true,
                                debt,
                                kind: "regular",
                              })
                            }
                            className="btn-primary !min-h-9 !px-3.5 !text-xs"
                          >
                            {t.dashboard.logPayment}
                          </button>
                        )}
                        <Link
                          href={`/debts/${debt.id}`}
                          className="btn-secondary !min-h-9 !px-3.5 !text-xs no-underline"
                        >
                          <span>{t.common.viewDetails}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>

                      <ActionMenu
                        label={`${t.common.manage} ${debt.name}`}
                        items={[
                          {
                            id: "edit",
                            label: t.common.edit,
                            icon: (
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            ),
                            onSelect: () =>
                              setFormModal({ open: true, editing: debt }),
                          },
                          {
                            id: "status",
                            label:
                              debt.status === "active"
                                ? t.common.markPaidOff
                                : t.common.reopen,
                            icon:
                              debt.status === "active" ? (
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  style={{ color: "var(--mint)" }}
                                  aria-hidden="true"
                                />
                              ) : (
                                <RotateCcw
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              ),
                            onSelect: () => handleRequestToggleStatus(debt),
                          },
                          {
                            id: "delete",
                            label: t.common.delete,
                            tone: "danger",
                            dividerBefore: true,
                            icon: (
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ),
                            onSelect: () => setDeleteTarget(debt),
                          },
                        ]}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t.debts.deleteConfirmTitle}
        body={
          deleteTarget ? (
            <>
              <strong className="text-[var(--text-primary)]">
                {deleteTarget.name}
              </strong>
              {" — "}
              {t.debts.deleteConfirmBody}
            </>
          ) : null
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        tone="danger"
        pending={isPending}
      />

      <ConfirmDialog
        open={Boolean(paidOffTarget)}
        onClose={() => setPaidOffTarget(null)}
        onConfirm={() => {
          if (paidOffTarget) executeStatusChange(paidOffTarget, "paid_off");
        }}
        title={t.debts.markPaidOffConfirmTitle}
        body={
          paidOffTarget ? (
            <>
              <strong className="text-[var(--text-primary)]">
                {paidOffTarget.name}
              </strong>{" "}
              ({formatMoney(paidOffTarget.currentBalance, currency)}) —{" "}
              {t.debts.markPaidOffConfirmBody}
            </>
          ) : null
        }
        confirmLabel={t.common.markPaidOff}
        cancelLabel={t.common.cancel}
        tone="default"
        pending={isPending}
      />

      <DebtFormModal
        open={formModal.open}
        onClose={() => setFormModal({ open: false, editing: null })}
        editingDebt={formModal.editing}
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

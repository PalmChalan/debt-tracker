"use client";

import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Flame,
  Landmark,
  Percent,
} from "lucide-react";
import { CollapsiblePanel } from "@/components/CollapsiblePanel";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DEBT_TYPE_VISUALS } from "@/components/debtVisuals";
import {
  DEBT_CATEGORIES,
  DEBT_TYPES,
  type DebtCategory,
  type DebtRow,
  type DebtType,
  type FamilyMemberRow,
  type Language,
  type MinimumPaymentType,
} from "@/db/schema";
import { ModalDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";
import { createDebtAction, updateDebtAction } from "@/lib/actions/debts";
import {
  computeMonthlyInterest,
  computeRequiredMinimum,
  generateProjectedSchedule,
  type DebtCalcInput,
} from "@/lib/finance/engine";
import {
  formatMoney,
  formatMonthLabel,
  fromMinorUnits,
  getCurrencyConfig,
  parseMoneyInput,
} from "@/lib/finance/money";
import { formatDurationMonths, getDictionary } from "@/lib/i18n";

interface DebtFormModalProps {
  open: boolean;
  onClose: () => void;
  editingDebt?: DebtRow | null;
  members: FamilyMemberRow[];
  currencyCode: string;
  language: Language;
}

export function DebtFormModal({
  open,
  onClose,
  editingDebt,
  members,
  currencyCode,
  language,
}: DebtFormModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);

  const formId = useId();
  const nameId = useId();
  const categoryId = useId();
  const ownerIdField = useId();
  const curBalId = useId();
  const origBalId = useId();
  const aprId = useId();
  const minPctId = useId();
  const minAmtId = useId();
  const instId = useId();
  const dueDayId = useId();
  const lenderId = useId();
  const notesId = useId();

  const t = getDictionary(language);
  const currency = getCurrencyConfig(currencyCode);

  const [name, setName] = useState("");
  const [category, setCategory] = useState<DebtCategory>("mortgage");
  const [debtType, setDebtType] = useState<DebtType>("reducing_balance");
  const [ownerId, setOwnerId] = useState<string>("");
  const [lender, setLender] = useState("");
  const [originalBalance, setOriginalBalance] = useState("");
  const [currentBalance, setCurrentBalance] = useState("");
  const [apr, setApr] = useState("6.0");
  const [minType, setMinType] = useState<MinimumPaymentType>("fixed");
  const [minAmount, setMinAmount] = useState("");
  const [minPercent, setMinPercent] = useState("8");
  const [totalInstallments, setTotalInstallments] = useState("");
  const [dueDay, setDueDay] = useState("25");
  const [startDate, setStartDate] = useState("");
  const [notes, setNotes] = useState("");
  const [minManuallyEdited, setMinManuallyEdited] = useState(false);
  const [origManuallyEdited, setOrigManuallyEdited] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFieldErrors({});
    setSubmitError(null);
    setIsDirty(false);
    if (editingDebt) {
      setName(editingDebt.name);
      setCategory(editingDebt.category);
      setDebtType(editingDebt.debtType);
      setOwnerId(editingDebt.ownerId ?? "");
      setLender(editingDebt.lender ?? "");
      setOriginalBalance(String(fromMinorUnits(editingDebt.originalBalance)));
      setCurrentBalance(String(fromMinorUnits(editingDebt.currentBalance)));
      setApr(String(editingDebt.annualInterestRate));
      setMinType(editingDebt.minimumPaymentType);
      setMinAmount(String(fromMinorUnits(editingDebt.minimumPaymentAmount)));
      setMinPercent(String(editingDebt.minimumPaymentPercent ?? 5));
      setTotalInstallments(
        editingDebt.totalInstallments ? String(editingDebt.totalInstallments) : ""
      );
      setDueDay(editingDebt.dueDay ? String(editingDebt.dueDay) : "");
      setStartDate(editingDebt.startDate ?? "");
      setNotes(editingDebt.notes ?? "");
      setMinManuallyEdited(true);
      setOrigManuallyEdited(true);
      setShowMore(
        Boolean(
          editingDebt.lender ||
            editingDebt.notes ||
            editingDebt.originalBalance !== editingDebt.currentBalance
        )
      );
    } else {
      setName("");
      setCategory("mortgage");
      setDebtType("reducing_balance");
      setOwnerId(members[0]?.id ?? "");
      setLender("");
      setOriginalBalance("");
      setCurrentBalance("");
      setApr("6.0");
      setMinType("fixed");
      setMinAmount("");
      setMinPercent("8");
      setTotalInstallments("");
      setDueDay("25");
      setStartDate("");
      setNotes("");
      setMinManuallyEdited(false);
      setOrigManuallyEdited(false);
      setShowMore(false);
    }
  }, [open, editingDebt, members]);

  useEffect(() => {
    if (debtType !== "fixed_zero" || minManuallyEdited) return;
    const balMinor = parseMoneyInput(currentBalance || originalBalance);
    const count = Number.parseInt(totalInstallments, 10);
    if (balMinor > 0 && Number.isFinite(count) && count > 0) {
      const perMonth = Math.ceil(balMinor / count);
      setMinAmount(String(fromMinorUnits(perMonth)));
    }
  }, [debtType, currentBalance, originalBalance, totalInstallments, minManuallyEdited]);

  const handleDebtTypeChange = (nextType: DebtType) => {
    setDebtType(nextType);
    setIsDirty(true);
    if (nextType === "fixed_zero") {
      setApr("0");
      setMinType("fixed");
      if (
        category === "mortgage" ||
        category === "credit_card" ||
        category === "overdraft"
      ) {
        setCategory("installment_0pct");
      }
    } else if (nextType === "credit_card") {
      setCategory("credit_card");
      if (apr === "0" || apr === "6.0") setApr("16");
      setMinType("percent_of_balance");
      if (!minAmount) setMinAmount("500");
    } else if (nextType === "interest_only") {
      setCategory("overdraft");
      setMinType("fixed");
      if (apr === "0") setApr("7.0");
    } else {
      setMinType("fixed");
      if (category === "overdraft" || category === "installment_0pct") {
        setCategory("mortgage");
      }
      if (apr === "0") setApr("6.0");
    }
  };

  const previewCalc = useMemo(() => {
    const curMinor = parseMoneyInput(currentBalance || originalBalance);
    const origMinor = Math.max(parseMoneyInput(originalBalance), curMinor);
    const minMinor =
      debtType === "interest_only" ? 0 : parseMoneyInput(minAmount);
    const parsedApr =
      debtType === "fixed_zero" ? 0 : Number.parseFloat(apr) || 0;
    const parsedPct = Number.parseFloat(minPercent) || 5;

    if (curMinor <= 0) return null;
    if (debtType !== "interest_only" && minMinor <= 0) return null;

    const input: DebtCalcInput = {
      id: "preview",
      name: name || "Preview",
      debtType,
      originalBalance: origMinor,
      currentBalance: curMinor,
      annualInterestRate: parsedApr,
      minimumPaymentType: debtType === "credit_card" ? minType : "fixed",
      minimumPaymentAmount: minMinor,
      minimumPaymentPercent:
        debtType === "credit_card" && minType === "percent_of_balance"
          ? parsedPct
          : null,
      dueDay: Number.parseInt(dueDay, 10) || null,
    };

    const firstInterest =
      debtType === "fixed_zero"
        ? 0
        : computeMonthlyInterest(curMinor, parsedApr);
    const reqMin = computeRequiredMinimum(input);
    const schedule = generateProjectedSchedule(input);

    return { firstInterest, reqMin, schedule };
  }, [
    currentBalance,
    originalBalance,
    minAmount,
    apr,
    minPercent,
    debtType,
    minType,
    dueDay,
    name,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors: Record<string, string> = {};

    const curMinor = parseMoneyInput(currentBalance || originalBalance);
    const origMinor = Math.max(parseMoneyInput(originalBalance), curMinor);
    const minMinor =
      debtType === "interest_only" ? 0 : parseMoneyInput(minAmount);

    if (!name.trim()) {
      nextErrors.name =
        language === "th"
          ? "กรุณาระบุชื่อรายการหนี้"
          : "Please enter a debt name.";
    }
    if (curMinor < 0 || origMinor <= 0) {
      nextErrors.currentBalance =
        language === "th"
          ? "กรุณาระบุยอดหนี้คงเหลือที่ถูกต้อง"
          : "Please enter a valid remaining balance.";
    }
    if (debtType !== "interest_only" && minMinor <= 0) {
      nextErrors.minAmount =
        language === "th"
          ? "กรุณาระบุยอดจ่ายขั้นต่ำต่อเดือน"
          : "Please enter a monthly minimum payment.";
    }

    const parsedDueDay = dueDay.trim() ? Number.parseInt(dueDay, 10) : null;
    if (
      dueDay.trim() &&
      (parsedDueDay === null ||
        !Number.isFinite(parsedDueDay) ||
        parsedDueDay < 1 ||
        parsedDueDay > 31)
    ) {
      nextErrors.dueDay =
        language === "th"
          ? "วันที่ครบกำหนดต้องอยู่ระหว่าง 1–31"
          : "Due day must be between 1 and 31.";
    }

    const parsedInstallments = totalInstallments.trim()
      ? Number.parseInt(totalInstallments, 10)
      : null;
    if (
      totalInstallments.trim() &&
      (parsedInstallments === null ||
        !Number.isFinite(parsedInstallments) ||
        parsedInstallments < 1 ||
        parsedInstallments > 600)
    ) {
      nextErrors.totalInstallments =
        language === "th"
          ? "จำนวนงวดต้องอยู่ระหว่าง 1–600"
          : "Installments must be between 1 and 600.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstKey = Object.keys(nextErrors)[0];
      const fieldIdMap: Record<string, string> = {
        name: nameId,
        currentBalance: curBalId,
        minAmount: minAmtId,
        dueDay: dueDayId,
        totalInstallments: instId,
      };
      const targetId = fieldIdMap[firstKey];
      if (targetId) document.getElementById(targetId)?.focus();
      return;
    }

    const payload = {
      name: name.trim(),
      category,
      debtType,
      ownerId: ownerId || null,
      lender: lender.trim() || null,
      originalBalance: origMinor,
      currentBalance: curMinor,
      annualInterestRate:
        debtType === "fixed_zero" ? 0 : Math.max(0, Number.parseFloat(apr) || 0),
      minimumPaymentType:
        debtType === "credit_card" ? minType : ("fixed" as const),
      minimumPaymentAmount: minMinor,
      minimumPaymentPercent:
        debtType === "credit_card" && minType === "percent_of_balance"
          ? Math.max(0.1, Number.parseFloat(minPercent) || 5)
          : null,
      totalInstallments:
        parsedInstallments && parsedInstallments > 0 ? parsedInstallments : null,
      dueDay:
        parsedDueDay && parsedDueDay >= 1 && parsedDueDay <= 31
          ? parsedDueDay
          : null,
      startDate: startDate || null,
      notes: notes.trim() || null,
    };

    startTransition(async () => {
      try {
        if (editingDebt) {
          await updateDebtAction(editingDebt.id, payload);
          showToast({
            tone: "success",
            message:
              language === "th"
                ? `บันทึกการแก้ไข "${payload.name}" แล้ว`
                : `Updated "${payload.name}"`,
          });
        } else {
          await createDebtAction(payload);
          showToast({
            tone: "success",
            message:
              language === "th"
                ? `เพิ่ม "${payload.name}" เข้าสู่บัญชีแล้ว`
                : `Added "${payload.name}" to your ledger`,
          });
        }
        router.refresh();
        onClose();
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : t.common.genericError
        );
      }
    });
  };

  const footerContent = (
    <div className="space-y-3">
      {previewCalc && (
        <div
          className="rounded-xl px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--bg-subtle)",
            border: "1px solid var(--border-hairline)",
          }}
        >
          {previewCalc.schedule.negativeAmortization ? (
            <div
              className="flex items-center gap-2 font-medium"
              style={{ color: "var(--danger)" }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t.dashboard.negativeAmortWarning} (
                {formatMoney(previewCalc.firstInterest, currencyCode)}
                {t.common.perMonth})
              </span>
            </div>
          ) : previewCalc.schedule.interestOnlyNoPrincipal ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">
                {t.debts.form.previewMinPayment}:{" "}
                <strong
                  className="tabular-nums"
                  style={{ color: "var(--warn)" }}
                >
                  {formatMoney(previewCalc.reqMin, currencyCode)}
                  {t.common.perMonth}
                </strong>
              </span>
              <span style={{ color: "var(--warn)" }}>
                {t.dashboard.interestOnlyNotice}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums">
              <span>
                <span className="text-[var(--text-muted)]">
                  {t.debts.form.previewMinPayment}:{" "}
                </span>
                <strong>{formatMoney(previewCalc.reqMin, currencyCode)}</strong>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">
                  {t.debts.form.previewMonthlyInt}:{" "}
                </span>
                <strong style={{ color: "var(--warn)" }}>
                  {formatMoney(previewCalc.firstInterest, currencyCode)}
                </strong>
              </span>
              <span>
                <span className="text-[var(--text-muted)]">
                  {t.debts.form.previewPayoff}:{" "}
                </span>
                <strong>
                  {formatMonthLabel(previewCalc.schedule.payoffMonth, language)} (
                  {formatDurationMonths(
                    previewCalc.schedule.monthsToPayoff,
                    language
                  )}
                  )
                </strong>
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-secondary">
          {t.common.cancel}
        </button>
        <button
          type="submit"
          form={formId}
          disabled={isPending}
          className="btn-primary"
        >
          {isPending ? t.common.saving : t.common.save}
        </button>
      </div>
    </div>
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingDebt ? t.debts.form.editTitle : t.debts.form.addTitle}
      maxWidthClass="max-w-2xl"
      closeLabel={t.common.close}
      isDirty={isDirty}
      discardPrompt={{
        title: t.common.discardTitle,
        body: t.common.discardBody,
        discardLabel: t.common.discardConfirm,
        keepLabel: t.common.keepEditing,
      }}
      footer={footerContent}
    >
      <form
        id={formId}
        onSubmit={handleSubmit}
        onChange={() => setIsDirty(true)}
        className="space-y-5"
        noValidate
      >
        {submitError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Debt Type Selector */}
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
            {t.debts.form.debtTypeLabel}
          </legend>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {DEBT_TYPES.map((dt) => {
              const selected = debtType === dt;
              const visual = DEBT_TYPE_VISUALS[dt];
              const TypeIcon =
                dt === "credit_card"
                  ? CreditCard
                  : dt === "fixed_zero"
                    ? Percent
                    : dt === "interest_only"
                      ? Flame
                      : Landmark;
              return (
                <button
                  key={dt}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleDebtTypeChange(dt)}
                  className="pressable rounded-xl border p-3.5 text-left cursor-pointer flex items-start gap-3"
                  style={{
                    borderColor: selected
                      ? visual.accentColor
                      : "var(--border-hairline)",
                    backgroundColor: selected
                      ? visual.softBg
                      : "var(--bg-elevated)",
                  }}
                >
                  <span
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      backgroundColor: selected
                        ? "var(--bg-surface)"
                        : visual.softBg,
                      color: visual.textColor,
                    }}
                  >
                    <TypeIcon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-bold leading-snug"
                      style={{
                        color: selected
                          ? visual.textColor
                          : "var(--text-primary)",
                      }}
                    >
                      {t.debtTypes[dt]}
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-[var(--text-secondary)]">
                      {t.debtTypes[`${dt}_desc` as const]}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Core Required Fields */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor={nameId} className="mb-1.5 block text-sm font-medium">
              {t.debts.form.nameLabel} *
            </label>
            <input
              id={nameId}
              data-autofocus
              type="text"
              required
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? `${nameId}-err` : undefined}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((p) => ({ ...p, name: "" }));
                }
              }}
              placeholder={t.debts.form.namePlaceholder}
              className="input-field"
            />
            {fieldErrors.name && (
              <p
                id={`${nameId}-err`}
                className="mt-1 text-xs"
                style={{ color: "var(--danger)" }}
              >
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor={categoryId} className="mb-1.5 block text-sm font-medium">
              {t.debts.form.categoryLabel}
            </label>
            <select
              id={categoryId}
              value={category}
              onChange={(e) => setCategory(e.target.value as DebtCategory)}
              className="input-field"
            >
              {DEBT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {t.categories[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={ownerIdField} className="mb-1.5 block text-sm font-medium">
              {t.debts.form.ownerLabel}
            </label>
            <select
              id={ownerIdField}
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="input-field"
            >
              <option value="">{t.common.unassigned}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={curBalId} className="mb-1.5 block text-sm font-medium">
              {t.debts.form.currentBalanceLabel} ({currency.symbol}) *
            </label>
            <CurrencyInput
              id={curBalId}
              required
              aria-invalid={Boolean(fieldErrors.currentBalance)}
              aria-describedby={
                fieldErrors.currentBalance ? `${curBalId}-err` : undefined
              }
              value={currentBalance}
              onValueChange={(val) => {
                setCurrentBalance(val);
                setIsDirty(true);
                if (!editingDebt && !origManuallyEdited) {
                  setOriginalBalance(val);
                }
                if (fieldErrors.currentBalance) {
                  setFieldErrors((p) => ({ ...p, currentBalance: "" }));
                }
              }}
              placeholder="0.00"
            />
            {fieldErrors.currentBalance && (
              <p
                id={`${curBalId}-err`}
                className="mt-1 text-xs"
                style={{ color: "var(--danger)" }}
              >
                {fieldErrors.currentBalance}
              </p>
            )}
          </div>

          {debtType !== "fixed_zero" ? (
            <div>
              <label htmlFor={aprId} className="mb-1.5 block text-sm font-medium">
                {t.debts.form.aprLabel}
              </label>
              <input
                id={aprId}
                type="number"
                step="0.01"
                min="0"
                max="200"
                value={apr}
                onChange={(e) => setApr(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
          ) : (
            <div>
              <label htmlFor={instId} className="mb-1.5 block text-sm font-medium">
                {t.debts.form.totalInstallmentsLabel}
              </label>
              <input
                id={instId}
                type="number"
                min="1"
                max="600"
                aria-invalid={Boolean(fieldErrors.totalInstallments)}
                aria-describedby={
                  fieldErrors.totalInstallments ? `${instId}-err` : undefined
                }
                value={totalInstallments}
                onChange={(e) => {
                  setTotalInstallments(e.target.value);
                  setMinManuallyEdited(false);
                  if (fieldErrors.totalInstallments) {
                    setFieldErrors((p) => ({ ...p, totalInstallments: "" }));
                  }
                }}
                placeholder="10"
                className="input-field tabular-nums"
              />
              {fieldErrors.totalInstallments && (
                <p
                  id={`${instId}-err`}
                  className="mt-1 text-xs"
                  style={{ color: "var(--danger)" }}
                >
                  {fieldErrors.totalInstallments}
                </p>
              )}
            </div>
          )}

          {/* Minimum Payment Rule */}
          {debtType === "credit_card" && (
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">
                {t.debts.form.minTypeLabel}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={minType === "percent_of_balance"}
                  onClick={() => setMinType("percent_of_balance")}
                  className="pressable rounded-lg border px-3 py-1.5 text-sm font-medium cursor-pointer"
                  style={{
                    borderColor:
                      minType === "percent_of_balance"
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    backgroundColor:
                      minType === "percent_of_balance"
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    color:
                      minType === "percent_of_balance"
                        ? "var(--accent-text)"
                        : "var(--text-primary)",
                  }}
                >
                  {t.debts.form.minTypePercent}
                </button>
                <button
                  type="button"
                  aria-pressed={minType === "fixed"}
                  onClick={() => setMinType("fixed")}
                  className="pressable rounded-lg border px-3 py-1.5 text-sm font-medium cursor-pointer"
                  style={{
                    borderColor:
                      minType === "fixed"
                        ? "var(--accent)"
                        : "var(--border-strong)",
                    backgroundColor:
                      minType === "fixed"
                        ? "var(--accent-soft)"
                        : "var(--bg-surface)",
                    color:
                      minType === "fixed"
                        ? "var(--accent-text)"
                        : "var(--text-primary)",
                  }}
                >
                  {t.debts.form.minTypeFixed}
                </button>
              </div>
            </div>
          )}

          {debtType === "credit_card" && minType === "percent_of_balance" && (
            <div>
              <label htmlFor={minPctId} className="mb-1.5 block text-sm font-medium">
                {t.debts.form.minPercentLabel}
              </label>
              <input
                id={minPctId}
                type="number"
                step="0.1"
                min="0.5"
                max="100"
                value={minPercent}
                onChange={(e) => setMinPercent(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
          )}

          {debtType === "interest_only" ? (
            <div>
              <span className="mb-1.5 block text-sm font-medium">
                {t.debts.form.minAmountLabel} ({currency.symbol})
              </span>
              <div
                className="input-field tabular-nums font-semibold"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  color: "var(--warn)",
                }}
              >
                {previewCalc
                  ? formatMoney(previewCalc.reqMin, currencyCode)
                  : formatMoney(0, currencyCode)}
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {t.debts.form.interestOnlyMinAutoHint}
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor={minAmtId} className="mb-1.5 block text-sm font-medium">
                {debtType === "credit_card" && minType === "percent_of_balance"
                  ? `${t.debts.form.minFloorLabel} (${currency.symbol}) *`
                  : `${t.debts.form.minAmountLabel} (${currency.symbol}) *`}
              </label>
              <CurrencyInput
                id={minAmtId}
                required
                aria-invalid={Boolean(fieldErrors.minAmount)}
                aria-describedby={
                  fieldErrors.minAmount ? `${minAmtId}-err` : undefined
                }
                value={minAmount}
                onValueChange={(val) => {
                  setMinAmount(val);
                  setMinManuallyEdited(true);
                  setIsDirty(true);
                  if (fieldErrors.minAmount) {
                    setFieldErrors((p) => ({ ...p, minAmount: "" }));
                  }
                }}
                placeholder="0.00"
              />
              {fieldErrors.minAmount && (
                <p
                  id={`${minAmtId}-err`}
                  className="mt-1 text-xs"
                  style={{ color: "var(--danger)" }}
                >
                  {fieldErrors.minAmount}
                </p>
              )}
              {debtType === "fixed_zero" && totalInstallments && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t.debts.form.autoCalcMinHint}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor={dueDayId} className="mb-1.5 block text-sm font-medium">
              {t.debts.form.dueDayLabel}
            </label>
            <input
              id={dueDayId}
              type="number"
              min="1"
              max="31"
              aria-invalid={Boolean(fieldErrors.dueDay)}
              aria-describedby={
                fieldErrors.dueDay ? `${dueDayId}-err` : undefined
              }
              value={dueDay}
              onChange={(e) => {
                setDueDay(e.target.value);
                if (fieldErrors.dueDay) {
                  setFieldErrors((p) => ({ ...p, dueDay: "" }));
                }
              }}
              placeholder="1 – 31"
              className="input-field tabular-nums"
            />
            {fieldErrors.dueDay && (
              <p
                id={`${dueDayId}-err`}
                className="mt-1 text-xs"
                style={{ color: "var(--danger)" }}
              >
                {fieldErrors.dueDay}
              </p>
            )}
          </div>
        </div>

        {/* Progressive disclosure for optional details */}
        <div
          className="border-t pt-3"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <button
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
            className="inline-flex min-h-11 md:min-h-8 items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {showMore ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {t.common.moreDetails}
          </button>

          <CollapsiblePanel open={showMore}>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={origBalId} className="mb-1.5 block text-sm font-medium">
                  {t.debts.form.originalBalanceLabel} ({currency.symbol})
                </label>
                <CurrencyInput
                  id={origBalId}
                  value={originalBalance}
                  onValueChange={(val) => {
                    setOriginalBalance(val);
                    setOrigManuallyEdited(true);
                    setIsDirty(true);
                  }}
                  placeholder={currentBalance || "0.00"}
                />
              </div>

              <div>
                <label htmlFor={lenderId} className="mb-1.5 block text-sm font-medium">
                  {t.debts.form.lenderLabel}
                </label>
                <input
                  id={lenderId}
                  type="text"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  placeholder={t.debts.form.lenderPlaceholder}
                  className="input-field"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor={notesId} className="mb-1.5 block text-sm font-medium">
                  {t.debts.form.notesLabel}
                </label>
                <textarea
                  id={notesId}
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t.debts.form.notesPlaceholder}
                  className="input-field"
                />
              </div>
            </div>
          </CollapsiblePanel>
        </div>
      </form>
    </ModalDialog>
  );
}

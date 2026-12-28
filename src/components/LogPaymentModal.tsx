"use client";

import { useEffect, useId, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownRight,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import type { DebtRow, Language, PaymentKind } from "@/db/schema";
import { CollapsiblePanel } from "@/components/CollapsiblePanel";
import { CurrencyInput } from "@/components/CurrencyInput";
import { ModalDialog } from "@/components/ModalDialog";
import { SegmentedControl } from "@/components/SegmentedControl";
import { useToast } from "@/components/ToastProvider";
import { deletePaymentAction, logPaymentAction } from "@/lib/actions/debts";
import {
  computeMonthlyInterest,
  computePaymentSplit,
  computeRequiredMinimum,
  simulateSingleDebtExcess,
} from "@/lib/finance/engine";
import {
  formatMoney,
  fromMinorUnits,
  getCurrencyConfig,
  getCurrentYearMonth,
  getTodayIso,
  parseMoneyInput,
} from "@/lib/finance/money";
import { formatDurationMonths, getDictionary } from "@/lib/i18n";

interface LogPaymentModalProps {
  open: boolean;
  onClose: () => void;
  debt: DebtRow | null;
  initialKind?: PaymentKind;
  prefilledExtraMinor?: number;
  currencyCode: string;
  language: Language;
}

export function LogPaymentModal({
  open,
  onClose,
  debt,
  initialKind = "regular",
  prefilledExtraMinor = 0,
  currencyCode,
  language,
}: LogPaymentModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showInterestOverride, setShowInterestOverride] = useState(false);

  const formId = useId();
  const payDateId = useId();
  const billMonthId = useId();
  const baseAmtId = useId();
  const extraAmtId = useId();
  const customIntId = useId();
  const noteId = useId();

  const t = getDictionary(language);
  const currency = getCurrencyConfig(currencyCode);

  const [kind, setKind] = useState<PaymentKind>(initialKind);
  const [paymentDate, setPaymentDate] = useState(getTodayIso());
  const [billingMonth, setBillingMonth] = useState(getCurrentYearMonth());
  const [baseAmount, setBaseAmount] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [customInterest, setCustomInterest] = useState("");
  const [note, setNote] = useState("");
  const [isDirty, setIsDirty] = useState(false);

  const regularTabId = useId();
  const extraTabId = useId();
  const payPanelId = useId();

  useEffect(() => {
    if (!open || !debt) return;
    setError(null);
    setIsDirty(false);
    setKind(initialKind);
    setPaymentDate(getTodayIso());
    setBillingMonth(getCurrentYearMonth());
    const reqMin = computeRequiredMinimum(debt);
    setBaseAmount(String(fromMinorUnits(reqMin)));
    setExtraAmount(
      prefilledExtraMinor > 0 ? String(fromMinorUnits(prefilledExtraMinor)) : ""
    );
    setCustomInterest("");
    setShowInterestOverride(false);
    setNote("");
  }, [open, debt, initialKind, prefilledExtraMinor]);

  const preview = useMemo(() => {
    if (!debt) return null;
    const baseMinor = kind === "regular" ? parseMoneyInput(baseAmount) : 0;
    const extraMinor = parseMoneyInput(extraAmount);
    const totalMinor = kind === "regular" ? baseMinor + extraMinor : extraMinor;

    const customIntMinor =
      customInterest.trim() !== ""
        ? parseMoneyInput(customInterest)
        : undefined;

    const split = computePaymentSplit(debt, totalMinor, kind, customIntMinor);

    let extraSavings: {
      interestSaved: number;
      monthsSaved: number;
      monthlyInterestSaved: number;
    } | null = null;
    if (split.extraPrincipal > 0 && debt.annualInterestRate > 0) {
      const sim = simulateSingleDebtExcess(debt, {
        oneTimeExtraMinor: split.extraPrincipal,
      });
      extraSavings = {
        interestSaved: sim.interestSaved,
        monthsSaved: sim.monthsSaved,
        monthlyInterestSaved: sim.monthlyInterestSaved,
      };
    }

    const defaultInterest =
      kind === "extra_lump_sum" || debt.debtType === "fixed_zero"
        ? 0
        : computeMonthlyInterest(debt.currentBalance, debt.annualInterestRate);

    return { split, totalMinor, extraSavings, defaultInterest };
  }, [debt, kind, baseAmount, extraAmount, customInterest]);

  if (!debt) return null;

  const pm = t.debtDetail.paymentModal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!preview || preview.totalMinor <= 0) {
      setError(
        language === "th"
          ? "กรุณาระบุจำนวนเงินที่จ่ายมากกว่า 0"
          : "Please enter a payment amount greater than 0."
      );
      document
        .getElementById(kind === "regular" ? baseAmtId : extraAmtId)
        ?.focus();
      return;
    }

    const customIntMinor =
      customInterest.trim() !== "" ? parseMoneyInput(customInterest) : null;

    const snapshotSplit = preview.split;
    const snapshotSavings = preview.extraSavings;

    startTransition(async () => {
      try {
        const res = await logPaymentAction({
          debtId: debt.id,
          paymentKind: kind,
          paymentDate,
          billingMonth,
          totalPaid: preview.totalMinor,
          customInterestPortion: customIntMinor,
          note: note.trim() || null,
        });

        let detail = "";
        if (res.paidOff) {
          detail =
            language === "th"
              ? `ปิดหนี้ "${debt.name}" เป็น 0 เรียบร้อยแล้ว!`
              : `"${debt.name}" is now cleared to 0!`;
        } else if (debt.debtType === "interest_only" && snapshotSavings && snapshotSavings.monthlyInterestSaved > 0) {
          detail =
            language === "th"
              ? `ลดดอกเบี้ยรายเดือนลง ${formatMoney(snapshotSavings.monthlyInterestSaved, currencyCode)}/เดือน`
              : `Monthly interest lowered by ${formatMoney(snapshotSavings.monthlyInterestSaved, currencyCode)}/mo`;
        } else if (snapshotSplit.totalPrincipalPaid > 0) {
          detail =
            language === "th"
              ? `ตัดเงินต้น ${formatMoney(snapshotSplit.totalPrincipalPaid, currencyCode)} · คงเหลือ ${formatMoney(res.balanceAfter, currencyCode)}`
              : `${formatMoney(snapshotSplit.totalPrincipalPaid, currencyCode)} principal cleared · ${formatMoney(res.balanceAfter, currencyCode)} left`;
        }

        showToast({
          tone: "success",
          celebrate: res.paidOff,
          message:
            language === "th"
              ? `บันทึกจ่าย ${formatMoney(snapshotSplit.totalPaid, currencyCode)} — ${debt.name}`
              : `Recorded ${formatMoney(snapshotSplit.totalPaid, currencyCode)} for ${debt.name}`,
          detail,
          action: {
            label: t.common.undo,
            onClick: async () => {
              await deletePaymentAction(res.paymentId);
              router.refresh();
            },
          },
        });

        router.refresh();
        onClose();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : t.common.genericError
        );
      }
    });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={kind === "regular" ? pm.regularTitle : pm.extraTitle}
      subtitle={
        <>
          {debt.name} · {t.debts.remaining}:{" "}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {formatMoney(debt.currentBalance, currencyCode)}
          </strong>
        </>
      }
      maxWidthClass="max-w-xl"
      closeLabel={t.common.close}
      isDirty={isDirty}
      discardPrompt={{
        title: t.common.discardTitle,
        body: t.common.discardBody,
        discardLabel: t.common.discardConfirm,
        keepLabel: t.common.keepEditing,
      }}
      footer={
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
            {isPending
              ? t.common.saving
              : kind === "regular"
                ? pm.submitRegular
                : pm.submitExtra}
          </button>
        </div>
      }
    >
      <form
        id={formId}
        onSubmit={handleSubmit}
        onChange={() => setIsDirty(true)}
        className="space-y-4"
        noValidate
      >
        {/* Switch between Monthly Payment (+ optional excess) and Standalone Extra Lump Sum */}
        <SegmentedControl
          role="tablist"
          ariaLabel={t.a11y.paymentType}
          value={kind}
          onChange={setKind}
          fullWidth
          options={[
            {
              value: "regular",
              id: regularTabId,
              ariaControls: payPanelId,
              label: t.debtDetail.logMonthlyPayment,
            },
            {
              value: "extra_lump_sum",
              id: extraTabId,
              ariaControls: payPanelId,
              activeTextColor: "var(--mint-text)",
              label: t.debtDetail.payExtraLumpSum,
            },
          ]}
        />

        <div
          id={payPanelId}
          role="tabpanel"
          aria-labelledby={kind === "regular" ? regularTabId : extraTabId}
          className="space-y-4"
        >

        <p className="text-xs text-[var(--text-secondary)]">
          {kind === "regular" ? pm.regularSub : pm.extraSub}
        </p>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md px-3.5 py-2.5 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={payDateId} className="mb-1.5 block text-sm font-medium">
              {pm.paymentDate}
            </label>
            <input
              id={payDateId}
              type="date"
              required
              value={paymentDate}
              onChange={(e) => {
                setPaymentDate(e.target.value);
                if (e.target.value.length >= 7) {
                  setBillingMonth(e.target.value.slice(0, 7));
                }
              }}
              className="input-field tabular-nums"
            />
          </div>

          <div>
            <label htmlFor={billMonthId} className="mb-1.5 block text-sm font-medium">
              {pm.billingMonth}
            </label>
            <input
              id={billMonthId}
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="input-field tabular-nums"
            />
          </div>
        </div>

        {kind === "regular" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={baseAmtId} className="mb-1.5 block text-sm font-medium">
                {pm.basePayment} ({currency.symbol}) *
              </label>
              <CurrencyInput
                id={baseAmtId}
                data-autofocus
                required
                aria-invalid={Boolean(error && preview && preview.totalMinor <= 0)}
                value={baseAmount}
                onValueChange={(val) => {
                  setBaseAmount(val);
                  setIsDirty(true);
                  if (error) setError(null);
                }}
              />
            </div>

            <div>
              <label
                htmlFor={extraAmtId}
                className="mb-1.5 block text-sm font-semibold"
                style={{ color: "var(--mint-text)" }}
              >
                {pm.extraAmount} ({currency.symbol})
              </label>
              <CurrencyInput
                id={extraAmtId}
                value={extraAmount}
                onValueChange={(val) => {
                  setExtraAmount(val);
                  setIsDirty(true);
                  if (error) setError(null);
                }}
                placeholder="0.00"
              />
            </div>
          </div>
        ) : (
          <div>
            <label
              htmlFor={extraAmtId}
              className="mb-1.5 block text-sm font-semibold"
              style={{ color: "var(--mint-text)" }}
            >
              {pm.lumpSumAmount} ({currency.symbol}) *
            </label>
            <CurrencyInput
              id={extraAmtId}
              data-autofocus
              required
              aria-invalid={Boolean(error && preview && preview.totalMinor <= 0)}
              value={extraAmount}
              onValueChange={(val) => {
                setExtraAmount(val);
                setIsDirty(true);
                if (error) setError(null);
              }}
              placeholder="0.00"
              className="text-base font-semibold"
            />
          </div>
        )}

        <div>
          <label htmlFor={noteId} className="mb-1.5 block text-sm font-medium">
            {t.common.notes}
          </label>
          <input
            id={noteId}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={pm.notePlaceholder}
            className="input-field"
          />
        </div>

        {/* Progressive disclosure for bank-statement interest override */}
        {debt.debtType !== "fixed_zero" && (
          <div>
            <button
              type="button"
              aria-expanded={showInterestOverride}
              onClick={() => setShowInterestOverride((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronDown
                data-open={showInterestOverride ? "true" : "false"}
                className="chevron-rotate h-3.5 w-3.5"
                aria-hidden="true"
              />
              {t.debtDetail.adjustBankStatement}
            </button>
            <CollapsiblePanel open={showInterestOverride}>
              <div className="mt-2">
                <label
                  htmlFor={customIntId}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {pm.overrideInterest} ({currency.symbol})
                </label>
                <input
                  id={customIntId}
                  type="number"
                  step="0.01"
                  min="0"
                  value={customInterest}
                  onChange={(e) => setCustomInterest(e.target.value)}
                  placeholder={
                    preview
                      ? `${fromMinorUnits(preview.defaultInterest).toFixed(2)}`
                      : "0.00"
                  }
                  className="input-field tabular-nums"
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {pm.overrideInterestHint}
                </p>
              </div>
            </CollapsiblePanel>
          </div>
        )}

        {/* Live Impact Breakdown */}
        <CollapsiblePanel
          open={Boolean(preview && preview.totalMinor > 0)}
          className="!mt-0"
        >
          {preview && preview.totalMinor > 0 && (
          <div className="pt-4">
          <div className="surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                {pm.liveBreakdown}
              </span>
              <span className="text-sm font-bold tabular-nums">
                {pm.totalPayment}:{" "}
                {formatMoney(preview.split.totalPaid, currencyCode)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="text-xs text-[var(--text-muted)]">
                  {pm.interestPaid}
                </div>
                <div
                  className="mt-0.5 text-sm font-bold tabular-nums"
                  style={{ color: "var(--warn)" }}
                >
                  {formatMoney(preview.split.interestPortion, currencyCode)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">
                  {pm.regularPrincipal}
                </div>
                <div className="mt-0.5 text-sm font-bold tabular-nums">
                  {formatMoney(preview.split.principalPortion, currencyCode)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">
                  {pm.excessPrincipal}
                </div>
                <div
                  className="mt-0.5 text-sm font-bold tabular-nums"
                  style={{ color: "var(--mint-text)" }}
                >
                  +{formatMoney(preview.split.extraPrincipal, currencyCode)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--text-muted)]">
                  {pm.newRemainingBalance}
                </div>
                <div className="mt-0.5 text-sm font-extrabold tabular-nums">
                  {formatMoney(preview.split.balanceAfter, currencyCode)}
                </div>
              </div>
            </div>

            {preview.totalMinor >
              debt.currentBalance + preview.split.interestPortion && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--warn-soft)",
                  color: "var(--warn)",
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{pm.overpaymentWarning}</span>
              </div>
            )}

            {preview.split.balanceAfter === 0 ? (
              <div
                className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--mint-soft)",
                  color: "var(--mint-text)",
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{pm.willPayOffDebt}</span>
              </div>
            ) : (
              preview.extraSavings &&
              (preview.extraSavings.interestSaved > 0 ||
                preview.extraSavings.monthsSaved > 0 ||
                preview.extraSavings.monthlyInterestSaved > 0) && (
                <div
                  className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--mint-soft)",
                    color: "var(--mint-text)",
                  }}
                >
                  <ArrowDownRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {debt.debtType === "interest_only" ? (
                    <span>
                      {t.debtDetail.monthlyInterestSaved}:{" "}
                      <strong className="tabular-nums">
                        {formatMoney(
                          preview.extraSavings.monthlyInterestSaved,
                          currencyCode
                        )}
                        {t.common.perMonth}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      {pm.interestSavedBanner}{" "}
                      <strong className="tabular-nums">
                        {formatMoney(
                          preview.extraSavings.interestSaved,
                          currencyCode
                        )}
                      </strong>{" "}
                      {pm.inFutureInterest}
                      {preview.extraSavings.monthsSaved > 0 && (
                        <>
                          {" "}
                          {pm.andMonthsFaster}{" "}
                          <strong className="tabular-nums">
                            {formatDurationMonths(
                              preview.extraSavings.monthsSaved,
                              language
                            )}
                          </strong>
                        </>
                      )}
                    </span>
                  )}
                </div>
              )
            )}
          </div>
          </div>
          )}
        </CollapsiblePanel>
        </div>
      </form>
    </ModalDialog>
  );
}

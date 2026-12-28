"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import type { DebtRow, Language } from "@/db/schema";
import { CurrencyInput } from "@/components/CurrencyInput";
import { ModalDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";
import { addBalanceAdjustmentAction } from "@/lib/actions/debts";
import {
  formatMoney,
  getCurrencyConfig,
  getTodayIso,
  parseMoneyInput,
} from "@/lib/finance/money";
import { getDictionary } from "@/lib/i18n";

export function AdjustBalanceModal({
  open,
  onClose,
  debt,
  currencyCode,
  language,
}: {
  open: boolean;
  onClose: () => void;
  debt: DebtRow;
  currencyCode: string;
  language: Language;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayIso());
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    amount?: string;
    reason?: string;
  }>({});
  const [isDirty, setIsDirty] = useState(false);

  const formId = useId();
  const amountId = useId();
  const dateId = useId();
  const reasonId = useId();

  const t = getDictionary(language);
  const am = t.debtDetail.adjustModal;
  const currency = getCurrencyConfig(currencyCode);

  useEffect(() => {
    if (!open) return;
    setDirection("increase");
    setAmount("");
    setDate(getTodayIso());
    setReason("");
    setError(null);
    setFieldErrors({});
    setIsDirty(false);
  }, [open]);

  const absMinor = parseMoneyInput(amount);
  const delta = direction === "increase" ? absMinor : -absMinor;
  const resultingBalance = Math.max(0, debt.currentBalance + delta);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: { amount?: string; reason?: string } = {};
    if (absMinor <= 0) {
      nextErrors.amount =
        language === "th"
          ? "กรุณาระบุจำนวนเงินมากกว่า 0"
          : "Please enter an amount greater than 0.";
    }
    if (!reason.trim()) {
      nextErrors.reason =
        language === "th" ? "กรุณาระบุเหตุผล" : "Please enter a reason.";
    }
    setFieldErrors(nextErrors);
    if (nextErrors.amount || nextErrors.reason) {
      document
        .getElementById(nextErrors.amount ? amountId : reasonId)
        ?.focus();
      return;
    }

    startTransition(async () => {
      try {
        await addBalanceAdjustmentAction({
          debtId: debt.id,
          adjustmentDate: date,
          deltaAmount: delta,
          reason: reason.trim(),
        });
        showToast({
          tone: "success",
          message:
            language === "th"
              ? `ปรับยอดหนี้ "${debt.name}" เรียบร้อยแล้ว`
              : `Adjusted balance for "${debt.name}"`,
          detail: `${formatMoney(delta, currencyCode, { signed: true })} → ${formatMoney(resultingBalance, currencyCode)}`,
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
      title={am.title}
      subtitle={am.subtitle}
      maxWidthClass="max-w-md"
      closeLabel={t.common.close}
      isDirty={isDirty}
      discardPrompt={{
        title: t.common.discardTitle,
        body: t.common.discardBody,
        discardLabel: t.common.discardConfirm,
        keepLabel: t.common.keepEditing,
      }}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t.common.cancel}
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isPending}
            className="btn-primary"
          >
            {isPending ? t.common.saving : am.submit}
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
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <span className="mb-1.5 block text-sm font-medium">
            {am.directionLabel}
          </span>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              aria-pressed={direction === "increase"}
              onClick={() => {
                setDirection("increase");
                setIsDirty(true);
              }}
              className="pressable rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold cursor-pointer"
              style={{
                borderColor:
                  direction === "increase"
                    ? "var(--warn)"
                    : "var(--border-hairline)",
                backgroundColor:
                  direction === "increase"
                    ? "var(--warn-soft)"
                    : "var(--bg-elevated)",
                color:
                  direction === "increase"
                    ? "var(--warn)"
                    : "var(--text-primary)",
              }}
            >
              {am.increase}
            </button>
            <button
              type="button"
              aria-pressed={direction === "decrease"}
              onClick={() => {
                setDirection("decrease");
                setIsDirty(true);
              }}
              className="pressable rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold cursor-pointer"
              style={{
                borderColor:
                  direction === "decrease"
                    ? "var(--mint)"
                    : "var(--border-hairline)",
                backgroundColor:
                  direction === "decrease"
                    ? "var(--mint-soft)"
                    : "var(--bg-elevated)",
                color:
                  direction === "decrease"
                    ? "var(--mint-text)"
                    : "var(--text-primary)",
              }}
            >
              {am.decrease}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={amountId} className="mb-1.5 block text-sm font-medium">
              {am.amountLabel} ({currency.symbol}) *
            </label>
            <CurrencyInput
              id={amountId}
              data-autofocus
              required
              aria-invalid={Boolean(fieldErrors.amount)}
              aria-describedby={
                fieldErrors.amount ? `${amountId}-err` : undefined
              }
              value={amount}
              onValueChange={(val) => {
                setAmount(val);
                setIsDirty(true);
                if (fieldErrors.amount) {
                  setFieldErrors((p) => ({ ...p, amount: undefined }));
                }
              }}
              placeholder="0.00"
            />
            {fieldErrors.amount && (
              <p
                id={`${amountId}-err`}
                className="mt-1 text-xs"
                style={{ color: "var(--danger)" }}
              >
                {fieldErrors.amount}
              </p>
            )}
          </div>
          <div>
            <label htmlFor={dateId} className="mb-1.5 block text-sm font-medium">
              {am.dateLabel}
            </label>
            <input
              id={dateId}
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-field tabular-nums"
            />
          </div>
        </div>

        <div>
          <label htmlFor={reasonId} className="mb-1.5 block text-sm font-medium">
            {am.reasonLabel} *
          </label>
          <input
            id={reasonId}
            type="text"
            required
            aria-invalid={Boolean(fieldErrors.reason)}
            aria-describedby={
              fieldErrors.reason ? `${reasonId}-err` : undefined
            }
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (fieldErrors.reason) {
                setFieldErrors((p) => ({ ...p, reason: undefined }));
              }
            }}
            placeholder={am.reasonPlaceholder}
            className="input-field"
          />
          {fieldErrors.reason && (
            <p
              id={`${reasonId}-err`}
              className="mt-1 text-xs"
              style={{ color: "var(--danger)" }}
            >
              {fieldErrors.reason}
            </p>
          )}
        </div>

        <div className="surface-subtle flex items-center justify-between px-4 py-3">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            {am.resultingBalance}
          </span>
          <span className="text-base font-bold tabular-nums">
            {formatMoney(resultingBalance, currencyCode)}
          </span>
        </div>
      </form>
    </ModalDialog>
  );
}

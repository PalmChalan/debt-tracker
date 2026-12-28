"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  AppSettingsRow,
  FamilyMemberRow,
  Language,
  ThemeMode,
} from "@/db/schema";
import { MEMBER_COLORS, MemberBadge } from "@/components/MemberBadge";
import { ConfirmDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";
import {
  createMemberAction,
  deleteMemberAction,
  importBackupAction,
  updateSettingsAction,
} from "@/lib/actions/settings";
import { SUPPORTED_CURRENCIES } from "@/lib/finance/money";
import { getDictionary } from "@/lib/i18n";

export function SettingsClient({
  settings,
  members,
}: {
  settings: AppSettingsRow;
  members: FamilyMemberRow[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isPending, startTransition] = useTransition();

  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberColor, setNewMemberColor] = useState("emerald");
  const [memberToDelete, setMemberToDelete] = useState<FamilyMemberRow | null>(
    null
  );
  const [backupPreview, setBackupPreview] = useState<{
    raw: unknown;
    membersCount: number;
    debtsCount: number;
    paymentsCount: number;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const currencyId = useId();
  const themeId = useId();
  const newMemberId = useId();

  const lang = settings.language;
  const t = getDictionary(lang);
  const st = t.settings;

  const handleSettingChange = (patch: {
    language?: Language;
    currencyCode?: string;
    theme?: ThemeMode;
  }) => {
    startTransition(async () => {
      try {
        await updateSettingsAction(patch);
        showToast({
          tone: "success",
          message:
            lang === "th" ? "บันทึกการตั้งค่าแล้ว" : "Preferences saved",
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

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const nameToAdd = newMemberName.trim();
    startTransition(async () => {
      try {
        await createMemberAction({
          name: nameToAdd,
          color: newMemberColor,
        });
        setNewMemberName("");
        showToast({
          tone: "success",
          message:
            lang === "th"
              ? `เพิ่มสมาชิก "${nameToAdd}" แล้ว`
              : `Added member "${nameToAdd}"`,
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

  const handleConfirmDeleteMember = () => {
    if (!memberToDelete) return;
    const target = memberToDelete;
    startTransition(async () => {
      try {
        await deleteMemberAction(target.id);
        setMemberToDelete(null);
        showToast({
          tone: "info",
          message:
            lang === "th"
              ? `ลบสมาชิก "${target.name}" แล้ว`
              : `Removed member "${target.name}"`,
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

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatusMsg(null);
    setBackupPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        !Array.isArray(parsed.debts) ||
        !Array.isArray(parsed.members)
      ) {
        setStatusMsg({ kind: "error", text: st.importInvalid });
        return;
      }
      setBackupPreview({
        raw: parsed,
        membersCount: parsed.members.length,
        debtsCount: parsed.debts.length,
        paymentsCount: Array.isArray(parsed.payments)
          ? parsed.payments.length
          : 0,
      });
    } catch {
      setStatusMsg({ kind: "error", text: st.importInvalid });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmImport = () => {
    if (!backupPreview) return;
    setStatusMsg(null);
    startTransition(async () => {
      try {
        await importBackupAction(backupPreview.raw);
        setBackupPreview(null);
        setStatusMsg({ kind: "success", text: st.importSuccess });
        showToast({ tone: "success", message: st.importSuccess });
        router.refresh();
      } catch (err) {
        setStatusMsg({
          kind: "error",
          text: err instanceof Error ? err.message : st.importInvalid,
        });
      }
    });
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
          {st.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {st.subtitle}
        </p>
      </div>

      {/* Display & Preferences */}
      <section className="ledger-sheet p-6 space-y-5">
        <h2 className="font-display text-lg font-bold">{st.generalTitle}</h2>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div>
            <span className="mb-1.5 block text-sm font-semibold">
              {st.languageLabel}
            </span>
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl p-1 border"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
              role="group"
              aria-label={st.languageLabel}
            >
              {(["en", "th"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={settings.language === code}
                  disabled={isPending}
                  onClick={() => handleSettingChange({ language: code })}
                  className="min-h-9 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all cursor-pointer"
                  style={{
                    backgroundColor:
                      settings.language === code
                        ? "var(--bg-surface)"
                        : "transparent",
                    color:
                      settings.language === code
                        ? "var(--accent-text)"
                        : "var(--text-secondary)",
                    boxShadow:
                      settings.language === code
                        ? "0 1px 4px rgba(0,0,0,0.16)"
                        : "none",
                  }}
                >
                  {code === "en" ? "English" : "ภาษาไทย"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor={currencyId}
              className="mb-1.5 block text-sm font-semibold"
            >
              {st.currencyLabel}
            </label>
            <select
              id={currencyId}
              value={settings.currencyCode}
              disabled={isPending}
              onChange={(e) =>
                handleSettingChange({ currencyCode: e.target.value })
              }
              className="input-field"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {lang === "th" ? c.nameTh : c.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={themeId}
              className="mb-1.5 block text-sm font-semibold"
            >
              {st.themeLabel}
            </label>
            <select
              id={themeId}
              value={settings.theme}
              disabled={isPending}
              onChange={(e) =>
                handleSettingChange({ theme: e.target.value as ThemeMode })
              }
              className="input-field"
            >
              <option value="light">{st.themes.light}</option>
              <option value="dark">{st.themes.dark}</option>
              <option value="system">{st.themes.system}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Family Members */}
      <section className="ledger-sheet p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-bold">{st.membersTitle}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {st.membersSub}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {members.map((m) => (
            <div
              key={m.id}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border pl-2 pr-1.5 py-1"
              style={{
                borderColor: "var(--border-hairline)",
                backgroundColor: "var(--bg-subtle)",
              }}
            >
              <MemberBadge member={m} />
              <button
                type="button"
                disabled={isPending}
                onClick={() => setMemberToDelete(m)}
                aria-label={`${t.common.delete} ${m.name}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddMember}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label htmlFor={newMemberId} className="sr-only">
              {st.addMemberPlaceholder}
            </label>
            <input
              id={newMemberId}
              type="text"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              placeholder={st.addMemberPlaceholder}
              className="input-field"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label={st.memberColor}
            >
              {MEMBER_COLORS.map((c) => {
                const colorLabel =
                  t.a11y.colorNames[
                    c.key as keyof typeof t.a11y.colorNames
                  ] ?? c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={newMemberColor === c.key}
                    onClick={() => setNewMemberColor(c.key)}
                    aria-label={colorLabel}
                    className="flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-full border cursor-pointer transition-transform hover:scale-105"
                    style={{
                      borderColor:
                        newMemberColor === c.key
                          ? "var(--text-primary)"
                          : "var(--border-strong)",
                    }}
                  >
                    <span
                      className={`h-4 w-4 rounded-full ${c.dot}`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={isPending || !newMemberName.trim()}
              className="btn-primary shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {st.addMemberBtn}
            </button>
          </div>
        </form>
      </section>

      {/* Local JSON Backup & Restore */}
      <section className="ledger-sheet p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold">{st.backupTitle}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {st.backupSub}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a href="/api/backup" download className="btn-primary no-underline">
            <Download className="h-4 w-4" aria-hidden="true" />
            {st.exportBtn}
          </a>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {st.importBtn}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFilePick}
            className="hidden"
          />
        </div>

        <p className="text-xs text-[var(--text-muted)]">{st.importWarning}</p>

        {backupPreview && (
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
            }}
          >
            <div className="text-sm font-bold">{st.importPreviewTitle}</div>
            <div className="text-xs text-[var(--text-secondary)] tabular-nums">
              {backupPreview.membersCount} {st.membersTitle} ·{" "}
              {backupPreview.debtsCount} {t.nav.debts} ·{" "}
              {backupPreview.paymentsCount} {t.debtDetail.historyTab}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href="/api/backup"
                download
                className="btn-secondary !min-h-9 !text-xs no-underline"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {st.downloadCurrentFirst}
              </a>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmImport}
                className="btn-danger !min-h-9 !text-xs"
              >
                {st.importConfirmBtn}
              </button>
              <button
                type="button"
                onClick={() => setBackupPreview(null)}
                className="btn-secondary !min-h-9 !text-xs"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        )}

        {statusMsg && (
          <div
            role={statusMsg.kind === "error" ? "alert" : "status"}
            className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
            style={{
              backgroundColor:
                statusMsg.kind === "success"
                  ? "var(--mint-soft)"
                  : "var(--danger-soft)",
              color:
                statusMsg.kind === "success"
                  ? "var(--mint-text)"
                  : "var(--danger)",
            }}
          >
            {statusMsg.kind === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </section>

      {/* Plain-Language Local Privacy Note */}
      <section className="surface-subtle p-5 flex items-start gap-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: "var(--mint-soft)",
            color: "var(--mint-text)",
          }}
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h3 className="text-sm font-bold">{st.cloudNoteTitle}</h3>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {st.cloudNoteBody}
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(memberToDelete)}
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleConfirmDeleteMember}
        title={t.common.delete}
        body={
          memberToDelete ? (
            <>
              <strong className="text-[var(--text-primary)]">
                {memberToDelete.name}
              </strong>{" "}
              — {st.deleteMemberConfirm}
            </>
          ) : null
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        tone="danger"
        pending={isPending}
      />
    </div>
  );
}

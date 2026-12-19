"use client";

import { PasswordField } from "./password-field";

import { FormEvent, useEffect, useRef, useState } from "react";
import { sessionChanged } from "./account";
import { ApiError, apiMutate } from "../lib/api";

type Props = {
  user: { id: string; email: string; displayName: string };
  self: boolean;
  onCancel: () => void;
  onSaved: () => void;
};

const field = "mt-2 block w-full rounded-xl border border-ink/20 bg-white px-4 py-3 text-base font-normal focus:outline-teal";

export function AdminPasswordDialog({ user, self, onCancel, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get("newPassword"));
    if (!newPassword.trim() || [...newPassword].length < 8) {
      setError("اكتب كلمة مرور من ٨ أحرف على الأقل، ولا تستخدم مسافات فقط.");
      return;
    }
    if (newPassword !== data.get("repeat")) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiMutate("/admin/users/" + user.id + "/password", "PATCH", {
        newPassword, adminPassword: data.get("adminPassword"),
      });
      if (self) {
        sessionChanged();
        window.location.replace("/login?passwordChanged=1");
        return;
      }
      onSaved();
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : 0;
      setError(status === 403 ? "تحقّق من كلمة مرور حساب الإدارة وصلاحياتك." :
        status === 401 ? "انتهت الجلسة. سجّل الدخول مجددًا." :
        status === 429 ? "محاولات كثيرة. حاول بعد دقيقة." :
        status === 404 ? "الحساب غير موجود." : "تعذّر تأكيد التغيير. راجع الاتصال وحاول مجددًا.");
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} dir="rtl" aria-labelledby="reset-title"
      onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}
      className="m-auto w-[min(92vw,460px)] rounded-3xl bg-white p-6 text-ink shadow-card backdrop:bg-ink/60">
      <h2 id="reset-title" className="text-xl font-black">تغيير كلمة المرور</h2>
      <div className="my-4 break-words rounded-2xl bg-sand p-4">
        <p className="font-black">{user.displayName}{self && " · حسابك"}</p>
        <p className="text-right text-sm" dir="ltr">{user.email}</p>
      </div>
      <form onSubmit={save} method="post">
        <fieldset disabled={saving} className="grid gap-4 text-sm font-bold">
          <PasswordField label="كلمة مرورك الحالية كمسؤول" className={field}  name="adminPassword" autoComplete="current-password" dir="ltr" required minLength={8} maxLength={128} />
          <PasswordField label="كلمة المرور الجديدة · ٨ أحرف على الأقل" className={field}  name="newPassword" autoComplete="new-password" dir="ltr" required minLength={8} maxLength={128} />
          <PasswordField label="تأكيد كلمة المرور الجديدة" className={field}  name="repeat" autoComplete="new-password" dir="ltr" required minLength={8} maxLength={128} />
          <p className="font-normal leading-6">{self ? "سيتم تسجيل خروجك من كل الأجهزة. سجّل الدخول مجددًا بكلمة المرور الجديدة." : "سيتم تسجيل خروج المستخدم من كل الأجهزة فور الحفظ."}</p>
          {error && <p role="alert" className="text-rose-700">{error}</p>}
          <div className="flex gap-3">
            <button type="submit" className="flex-1 rounded-xl bg-teal px-4 py-3 text-white disabled:opacity-60">{saving ? "جارٍ الحفظ…" : "حفظ كلمة المرور"}</button>
            <button type="button" onClick={onCancel} className="rounded-xl border px-5 py-3">إلغاء</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}

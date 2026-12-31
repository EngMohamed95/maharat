"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { apiMutate, ApiError } from "../lib/api";
import { useValidation } from "./auth-frame";
import { PasswordField } from "./password-field";
import { useText } from "./ui";

const card = "rounded-[2rem] bg-white p-7 shadow-card sm:p-9";
const field = "mt-2 w-full rounded-xl border border-ink/15 px-4 py-3 outline-none focus:border-teal";
const submitButton = "mt-6 w-full rounded-xl bg-coral px-5 py-3 font-black text-white disabled:opacity-60";

function Failure({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">
      {children}
    </p>
  );
}

const RESEND_SECONDS = 60;
const latinDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[^0-9]/g, "").slice(0, 6);

export function ForgotPassword() {
  const tx = useText();
  const { hint, bind } = useValidation();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  function fail(e: unknown) {
    const status = e instanceof ApiError ? e.status : 0;
    setError(
      status === 429
        ? tx("محاولات كثيرة. حاول بعد دقيقة.", "Too many attempts. Try again in a minute.")
        : status === 422
          ? tx("الكود غير صحيح أو انتهت صلاحيته. راجعه أو اطلب كودًا جديدًا.", "Incorrect or expired code. Check it or request a new one.")
          : status === 400
            ? tx("راجع البيانات المدخلة.", "Check the details you entered.")
            : status === 503
              ? tx("إرسال البريد غير متاح حاليًا.", "Email is unavailable at the moment.")
              : tx("تعذّر إرسال الطلب. حاول مجددًا.", "Could not send the request. Try again."),
    );
  }
  async function request() {
    setBusy(true);
    setError("");
    try {
      await apiMutate("/auth/forgot-password", "POST", { email: email.trim() });
      setSent(true);
      setCode("");
      setWait(RESEND_SECONDS);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get("password"));
    if (newPassword !== data.get("repeat")) return setError(tx("كلمتا المرور غير متطابقتين.", "The passwords do not match."));
    setBusy(true);
    setError("");
    try {
      await apiMutate("/auth/reset-password", "POST", { email: email.trim(), code, newPassword });
      location.replace("/login?passwordChanged=1");
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  }
  return (
    <section className={card}>
      <h1 className="text-3xl font-black">{tx("نسيت كلمة المرور؟", "Forgot your password?")}</h1>
      {sent ? (
        <form onSubmit={reset}>
          <p role="status" className="mt-4 leading-7">
            {tx("لو البريد ده مسجّل عندنا، هيوصلك كود من 6 أرقام على", "If it is registered, a 6-digit code is on its way to")}{" "}
            <bdi className="font-bold">{email.trim()}</bdi>
            {tx(". الكود صالح لمدة 10 دقائق. راجع كمان الرسائل غير المرغوبة.", ". It works for 10 minutes. Check your spam folder too.")}
          </p>
          <label className="mt-6 block text-sm font-bold">
            {tx("كود التأكيد", "Verification code")}
            <input
              className={field + " text-center text-2xl tracking-[0.4em]"}
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              value={code}
              onChange={(event) => setCode(latinDigits(event.target.value))}
            />
          </label>
          {(["password", "repeat"] as const).map((name) => (
            <div key={name}>
              <PasswordField
                label={
                  name === "password"
                    ? tx("كلمة المرور الجديدة · ٨ أحرف على الأقل", "New password · 8 characters minimum")
                    : tx("تأكيد كلمة المرور", "Confirm password")
                }
                {...bind(name)}
                autoComplete="new-password"
                wrapperClassName="mt-5 block text-sm font-bold"
                className={field}
                required
                minLength={8}
                maxLength={128}
              />
              {hint(name)}
            </div>
          ))}
          <p className="mt-4 text-sm leading-6">
            {tx("هيتم تسجيل خروجك من كل الأجهزة.", "You will be signed out on every device.")}
          </p>
          {error && <Failure>{error}</Failure>}
          <button disabled={busy} className={submitButton}>
            {busy ? tx("لحظة…", "One moment…") : tx("حفظ كلمة المرور", "Save password")}
          </button>
          <button
            type="button"
            disabled={busy || wait > 0}
            onClick={() => void request()}
            className="mt-4 block w-full font-bold text-teal disabled:opacity-60"
          >
            {wait > 0
              ? tx("إعادة إرسال الكود بعد " + wait + " ثانية", "Resend code in " + wait + "s")
              : tx("إعادة إرسال الكود", "Resend code")}
          </button>
          <button
            type="button"
            className="mt-4 block w-full font-bold text-teal"
            onClick={() => {
              setSent(false);
              setError("");
            }}
          >
            {tx("تغيير البريد", "Change email")}
          </button>
        </form>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void request();
          }}
        >
          <p className="mt-3 leading-7">
            {tx("اكتب بريدك وهنبعت لك كود لاختيار كلمة مرور جديدة.", "Enter your email and we will send you a code.")}
          </p>
          <label className="mt-6 block text-sm font-bold">
            {tx("البريد الإلكتروني", "Email address")}
            <input
              {...bind("email")}
              type="email"
              dir="ltr"
              autoComplete="username"
              required
              maxLength={320}
              className={field}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {hint("email")}
          {error && <Failure>{error}</Failure>}
          <button disabled={busy} className={submitButton}>
            {busy ? tx("جارٍ الإرسال…", "Sending…") : tx("أرسل الكود", "Send code")}
          </button>
        </form>
      )}
      <Link className="mt-5 block text-center font-bold text-teal" href="/login">
        {tx("رجوع لتسجيل الدخول", "Back to sign in")}
      </Link>
    </section>
  );
}

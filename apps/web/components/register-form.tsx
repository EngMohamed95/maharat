"use client";
import { useText } from "./ui";

import { useValidation } from "./auth-frame";

import { PasswordField } from "./password-field";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { deviceZone } from "../lib/regions";
import { sessionChanged } from "./account";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const RESEND_SECONDS = 60;
const input = "mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal focus:outline-teal";

export function RegisterForm({ applying, tutor }: { applying: boolean; tutor?: string }) {
  const tx = useText();
  const { hint, bind } = useValidation();
  const days = [
    tx("الأحد", "Sunday"),
    tx("الاثنين", "Monday"),
    tx("الثلاثاء", "Tuesday"),
    tx("الأربعاء", "Wednesday"),
    tx("الخميس", "Thursday"),
    tx("الجمعة", "Friday"),
    tx("السبت", "Saturday"),
  ];
  const [teacher, setTeacher] = useState(applying);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  // Details waiting for the emailed code. The account is created only once the code is confirmed.
  const [draft, setDraft] = useState<Record<string, unknown>>();
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function post(path: string, body: unknown) {
    const csrf = await fetch(API + "/auth/csrf", { credentials: "include" }).then((r) => r.json());
    return fetch(API + path, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json", "x-csrf-token": csrf.csrfToken },
      body: JSON.stringify(body),
    });
  }

  async function sendCode(data: Record<string, unknown>) {
    setPending(true);
    setError("");
    try {
      const response = await post("/auth/register/code", { email: data.email });
      if (response.status === 409)
        return setError(tx("هذا البريد مسجّل بالفعل. سجّل الدخول بحسابك.", "Email already registered. Sign in."));
      if (response.status === 429)
        return setError(
          tx("طلبت أكواد كثيرة. انتظر قليلًا ثم حاول مجددًا.", "Too many codes requested. Wait a while and retry."),
        );
      if (response.status === 400)
        return setError(tx("اكتب بريدًا إلكترونيًا صحيحًا", "Enter a valid email address"));
      if (!response.ok) throw Error();
      setCode("");
      setWait(RESEND_SECONDS);
      setDraft(data);
    } catch {
      setError(
        tx(
          "تعذّر إرسال كود التأكيد. راجع البريد وحاول مجددًا.",
          "Unable to send the code. Check your email address and retry.",
        ),
      );
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data = {
      ...fields,
      displayName: String(fields.displayName).trim(),
      kind: teacher ? "tutor" : "student",
      timeZone: deviceZone(),
      acceptTerms: fields.acceptTerms === "on",
      ...(teacher
        ? {
            day: Number(fields.day),
            hour: Number(fields.hour),
            headline: String(fields.headline).trim(),
            biography: String(fields.biography).trim(),
          }
        : {}),
    };
    void sendCode(data);
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await post("/auth/register", { ...draft, code });
      if (response.status === 422)
        return setError(
          tx(
            "الكود غير صحيح أو انتهت صلاحيته. راجعه أو اطلب كودًا جديدًا.",
            "Incorrect or expired code. Check it or request a new one.",
          ),
        );
      if (response.status === 409)
        return setError(tx("هذا البريد مسجّل بالفعل. سجّل الدخول بحسابك.", "Email already registered. Sign in."));
      if (response.status === 429)
        return setError(tx("محاولات كثيرة. حاول بعد دقيقة.", "Too many attempts. Try again in a minute."));
      if (response.status === 400)
        return setError(
          tx(
            "راجع البيانات وطول النصوص بعد حذف المسافات الزائدة.",
            "Check details and length after removing extra spaces.",
          ),
        );
      if (!response.ok) throw Error();
      const course = new URLSearchParams(location.search).get("course");
      sessionChanged();
      if (teacher) setSent(true);
      else
        window.location.replace(
          tutor
            ? "/student/book/" +
                encodeURIComponent(tutor) +
                (course ? "?course=" + encodeURIComponent(course) : "") +
                "#booking"
            : "/student",
        );
    } catch {
      setError(
        tx(
          "تعذّر إكمال التسجيل. تحقق من الاتصال وحاول مجددًا.",
          "Registration failed. Check your connection and retry.",
        ),
      );
    } finally {
      setPending(false);
    }
  }

  if (sent)
    return (
      <section className="space-y-5 rounded-3xl bg-white p-8 shadow-card">
        <h1 className="text-2xl font-black">{tx("طلب التدريس قيد المراجعة", "Tutor application under review")}</h1>
        <p>
          {tx(
            "أنشأنا حسابك. بعد موافقة الإدارة هيظهر ملفك للطلاب وتقدر تنشئ كورساتك.",
            "Account created. Once approved, your profile goes live and you can create your courses.",
          )}
        </p>
        <Link href="/account" className="block font-bold text-teal">
          {tx("الملف الشخصي ←", "Profile →")}
        </Link>
      </section>
    );

  return (
    <>
    {draft && (
      <form onSubmit={confirm} className="rounded-[2rem] bg-white p-6 shadow-card sm:p-9">
        <h1 className="text-3xl font-black">{tx("تأكيد البريد الإلكتروني", "Confirm your email")}</h1>
        <p className="mt-4 leading-7">
          {tx("بعتنا كود من 6 أرقام إلى", "We sent a 6-digit code to")} <bdi className="font-bold">{String(draft.email)}</bdi>
          {tx(". لو مش ظاهر، راجع الرسائل غير المرغوبة.", ". Check your spam folder if you cannot find it.")}
        </p>
        <fieldset disabled={pending} className="mt-6 grid min-w-0 gap-5 font-bold">
          <label>
            {tx("كود التأكيد", "Verification code")}
            <input
              className={input + " text-center text-2xl tracking-[0.4em]"}
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              pattern="[0-9]{6}"
              value={code}
              onChange={(event) =>
                setCode(
                  event.target.value
                    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
                    .replace(/[^0-9]/g, "")
                    .slice(0, 6),
                )
              }
            />
          </label>
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          <button className="rounded-xl bg-coral p-4 font-black text-white disabled:opacity-60">
            {pending ? tx("لحظة…", "One moment…") : tx("تأكيد وإنشاء الحساب", "Confirm and create account")}
          </button>
          <button
            type="button"
            disabled={wait > 0}
            onClick={() => void sendCode(draft)}
            className="text-teal disabled:opacity-60"
          >
            {wait > 0
              ? tx("إعادة إرسال الكود بعد " + wait + " ثانية", "Resend code in " + wait + "s")
              : tx("إعادة إرسال الكود", "Resend code")}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(undefined);
              setError("");
            }}
            className="text-teal"
          >
            {tx("تعديل البيانات", "Edit details")}
          </button>
        </fieldset>
      </form>
    )}
    <form onSubmit={submit} hidden={!!draft} className="rounded-[2rem] bg-white p-6 shadow-card sm:p-9">
      <h1 className="text-3xl font-black">{tx("إنشاء حساب", "Create account")}</h1>
      <fieldset disabled={pending} className="mt-6 grid min-w-0 gap-5 font-bold">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-sand p-1">
          {[tx("طالب", "Student"), tx("معلّم", "Tutor")].map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setTeacher(Boolean(i));
                setError("");
              }}
              aria-pressed={Boolean(i) === teacher}
              className="rounded-xl p-3 aria-pressed:bg-ink aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          {tx("الاسم الكامل", "Full name")}
          <input
            className={input}
            {...bind("displayName")}
            autoComplete="name"
            required
            minLength={2}
            maxLength={120}
          />
        </label>
        {hint("displayName")}
        <label>
          {tx("البريد الإلكتروني", "Email address")}
          <input
            className={input}
            dir="ltr"
            {...bind("email")}
            type="email"
            autoComplete="email"
            required
            maxLength={320}
          />
        </label>
        {hint("email")}
        <PasswordField
          label={tx("كلمة المرور · ٨ أحرف على الأقل", "Password · 8 characters minimum")}
          className={input}
          {...bind("password")}
          autoComplete="new-password"
          dir="ltr"
          required
          minLength={8}
          maxLength={128}
        />
        {hint("password")}
        {teacher && (
          <>
            <p className="rounded-xl bg-sand p-4 text-sm leading-6">
              {tx(
                "تراجع الإدارة طلبك قبل نشر ملفك. اختر فترة أسبوعية مدتها ساعتان لاستقبال الحجوزات بتوقيتك المحلي، وتقدر تعدّل مواعيدك بعد القبول.",
                "An admin reviews your application before publication. Choose a weekly two-hour slot in your local time. You can change your hours once approved.",
              )}
            </p>
            <label>
              {tx("عنوان ملفك", "Profile headline")}
              <input
                className={input}
                {...bind("headline")}
                placeholder={tx("مثال: معلّم محادثة إنجليزية للمبتدئين", "Example – English for beginners")}
                required
                minLength={5}
                maxLength={180}
              />
            </label>
            {hint("headline")}
            <label>
              {tx(
                "نبذة عن خبرتك وطريقة التدريس · ٢٠ حرفًا على الأقل",
                "Experience and teaching approach · 20 characters minimum",
              )}
              <textarea
                rows={4}
                className={input}
                {...bind("biography")}
                required
                minLength={20}
                maxLength={3000}
              />
            </label>
            {hint("biography")}
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                {tx("لغة التدريس", "Teaching language")}
                <select className={input} name="language">
                  <option value="ar">{tx("العربية", "Arabic")}</option>
                  <option value="en">{tx("الإنجليزية", "English")}</option>
                  <option value="fr">{tx("الفرنسية", "French")}</option>
                  <option value="de">{tx("الألمانية", "German")}</option>
                  <option value="es">{tx("الإسبانية", "Spanish")}</option>
                </select>
              </label>
              <label>
                {tx("يوم التدريس", "Teaching day")}
                <select className={input} name="day">
                  {days.map((d, i) => (
                    <option value={i} key={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tx("الفترة الأسبوعية", "Weekly time slot")}
                <select className={input} name="hour" dir="ltr" defaultValue="16">
                  {Array.from({ length: 23 }, (_, i) => (
                    <option key={i} value={i}>
                      {i}:00 – {i + 2}:00
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}
        <label className="flex items-start gap-3 text-sm font-normal leading-6">
          <input type="checkbox" name="acceptTerms" required className="mt-1 h-5 w-5 shrink-0 accent-teal" />
          <span>
            {tx("أوافق على ", "I agree to the ")}
            <Link className="font-bold text-teal underline" href="/terms" target="_blank">
              {tx("الشروط والأحكام", "Terms")}
            </Link>
            {tx(" و", " and ")}
            <Link className="font-bold text-teal underline" href="/refunds" target="_blank">
              {tx("سياسة الاسترجاع", "Refund policy")}
            </Link>
            {tx("، وقرأت ", ", and have read the ")}
            <Link className="font-bold text-teal underline" href="/privacy" target="_blank">
              {tx("سياسة الخصوصية", "Privacy policy")}
            </Link>
            .
          </span>
        </label>
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
        <button className="rounded-xl bg-coral p-4 font-black text-white disabled:opacity-60">
          {pending
            ? tx("جارٍ إرسال الكود…", "Sending code…")
            : teacher
              ? tx("إرسال طلب التدريس", "Apply to teach")
              : tx("إنشاء حساب طالب", "Create student account")}
        </button>
      </fieldset>
      <Link href="/login" className="mt-5 block text-center font-bold text-teal">
        {tx("عندك حساب؟ سجّل الدخول", "Already registered? Sign in")}
      </Link>
    </form>
    </>
  );
}

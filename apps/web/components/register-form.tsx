"use client";
import { useText } from "./ui";

import { useValidation } from "./auth-frame";

import { PasswordField } from "./password-field";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { sessionChanged } from "./account";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data = {
      ...fields,
      displayName: String(fields.displayName).trim(),
      kind: teacher ? "tutor" : "student",
      ...(teacher
        ? {
            rate: Number(fields.rate),
            day: Number(fields.day),
            hour: Number(fields.hour),
            headline: String(fields.headline).trim(),
            biography: String(fields.biography).trim(),
          }
        : {}),
    };
    setPending(true);
    setError("");
    try {
      const csrf = await fetch(API + "/auth/csrf", { credentials: "include" }).then((r) => r.json());
      const response = await fetch(API + "/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-csrf-token": csrf.csrfToken },
        body: JSON.stringify(data),
      });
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
            "أنشأنا حسابك. تقدر تستخدم لوحة الطالب الآن، وهيظهر ملفك في دليل المعلّمين بعد موافقة الإدارة.",
            "Account created. Use your student dashboard now. Your profile will appear once approved.",
          )}
        </p>
        <Link href="/student" className="block font-bold text-teal">
          {tx("فتح لوحة الطالب ←", "Student dashboard →")}
        </Link>
      </section>
    );

  return (
    <form onSubmit={submit} className="rounded-[2rem] bg-white p-6 shadow-card sm:p-9">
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
                "تراجع الإدارة طلبك قبل نشر ملفك. اختر فترة أسبوعية مدتها ساعتان لاستقبال الحجوزات بتوقيت القاهرة.",
                "An admin reviews your application before publication. Choose a weekly two-hour slot in Cairo time.",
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
                {tx("سعر الساعة بالدولار", "Hourly rate in USD")}
                <input className={input} {...bind("rate")} type="number" required min={1} max={1000} />
              </label>
              {hint("rate")}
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
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
        <button className="rounded-xl bg-coral p-4 font-black text-white disabled:opacity-60">
          {pending
            ? tx("جارٍ التسجيل…", "Signing up…")
            : teacher
              ? tx("إرسال طلب التدريس", "Apply to teach")
              : tx("إنشاء حساب طالب", "Create student account")}
        </button>
      </fieldset>
      <Link href="/login" className="mt-5 block text-center font-bold text-teal">
        {tx("عندك حساب؟ سجّل الدخول", "Already registered? Sign in")}
      </Link>
    </form>
  );
}

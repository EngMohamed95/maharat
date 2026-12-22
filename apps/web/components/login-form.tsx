"use client";

import { PasswordField } from "./password-field";

import Link from "next/link";
import { sessionChanged } from "./account";
import { FormEvent, useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";


export function LoginForm() {

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [changed, setChanged] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("passwordChanged") === "1") {
      setChanged(true);
      setEmail("");
      setPassword("");
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const csrfResponse = await fetch(`${API_URL}/auth/csrf`, { credentials: "include" });
      const { csrfToken } = (await csrfResponse.json()) as { csrfToken: string };
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message.join("، ") : payload.message);
      const roles = payload.user.roles as string[];
      const tutor = new URLSearchParams(location.search).get("tutor");
      const course = new URLSearchParams(location.search).get("course");
      const lesson = new URLSearchParams(location.search).get("lesson");
      sessionChanged();
      const live = new URLSearchParams(location.search).get("live");
      if (live && /^[a-f0-9-]{36}$/i.test(live)) {
        window.location.replace("/live/" + live);
        return;
      }
      if (course && !tutor && /^[a-f0-9-]{36}$/i.test(course) && roles.includes("STUDENT")) {
        window.location.replace("/student/courses?course=" + encodeURIComponent(course));
        return;
      }
      window.location.replace(lesson && /^(?:[a-f0-9-]{36}|v1_[a-z0-9_-]{40,200})$/i.test(lesson) ? "/lessons/"+lesson+(new URLSearchParams(location.search).get("join")==="1"?"?join=1":"") : new URLSearchParams(location.search).get("next") === "groups" && roles.includes("STUDENT") ? "/student/groups" : tutor && roles.includes("STUDENT") ? "/student/book/" + encodeURIComponent(tutor) + (course ? "?course="+encodeURIComponent(course):"") + "#booking" : roles.includes("ADMIN") ? "/admin" : roles.includes("TUTOR") ? "/tutor" : "/student");

    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-[2rem] bg-white p-7 shadow-card sm:p-9">
      <h1 className="text-3xl font-black">مرحبًا بعودتك</h1>
      {changed && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">تم تغيير كلمة مرورك. سجّل الدخول بكلمة المرور الجديدة.</p>}
      <label className="mt-6 block text-sm font-bold">البريد الإلكتروني<input autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} type="email" required className="mt-2 w-full rounded-xl border border-ink/15 px-4 py-3 outline-none focus:border-teal" /></label>
      <PasswordField label="كلمة المرور" autoComplete="current-password" wrapperClassName="mt-4 block text-sm font-bold" value={password} onChange={(event) => setPassword(event.target.value)} required className="mt-2 w-full rounded-xl border border-ink/15 px-4 py-3 outline-none focus:border-teal" />
      {error ? <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p> : null}
      <button disabled={loading} className="mt-6 w-full rounded-xl bg-coral px-5 py-3 font-black text-white disabled:opacity-60">{loading ? "جارٍ الدخول…" : "تسجيل الدخول"}</button>
      <Link className="mt-5 block text-center font-bold text-teal" href="/register">إنشاء حساب جديد</Link>
    </form>
  );
}


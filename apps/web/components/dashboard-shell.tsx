"use client";

import { MobileMenu } from "./mobile-menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar, sessionChanged, useAccount } from "./account";
import { ApiError, apiMutate } from "../lib/api";

export type DashboardRole = "student" | "tutor" | "admin";

const roleConfig = {
  student: {
    label: "الطالب",
    accent: "bg-coral",
    links: [
      { label: "نظرة عامة", href: "/student" },
      { label: "حجوزاتي ومواعيدي", href: "/student/lessons" },
      { label: "كورساتي", href: "/student/courses" },
      { label: "الكورسات الجماعية", href: "/student/groups" },
      { label: "احجز درسًا", href: "/student/book" },
    ],
  },
  tutor: {
    label: "المعلّم",
    accent: "bg-teal",
    links: [
      { label: "نظرة عامة", href: "/tutor" },
      { label: "دروسي ومواعيدي", href: "/tutor/lessons" },
      { label: "كورساتي وطلابي", href: "/tutor/courses" },
    ],
  },
  admin: {
    label: "الإدارة",
    accent: "bg-ink",
    links: [
      { label: "نظرة عامة", href: "/admin" },
      { label: "طلبات المعلّمين", href: "/admin/applications" },
      { label: "المستخدمون", href: "/admin/users" },
      { label: "الحجوزات", href: "/admin/bookings" },
      { label: "سجل النشاط", href: "/admin/activity" },
    ],
  },
} satisfies Record<DashboardRole, { label: string; accent: string; links: { label: string; href: string }[] }>;

export function DashboardShell({
  role,
  title,
  subtitle,
  user,
  children,
}: {
  role: DashboardRole;
  title: string;
  subtitle: string;
  user?: { displayName: string; email: string } | null;
  children: ReactNode;
}) {
  const config = roleConfig[role];
  const {account}=useAccount();
  const links = [...config.links, {label:"الملف الشخصي والأمان",href:"/account"}];
  if(role==="student" && account?.roles.includes("TUTOR")) links.push({label:"لوحة المعلّم",href:"/tutor"});
  if(role==="tutor" && account?.roles.includes("STUDENT")) links.push({label:"لوحة الطالب",href:"/student"});
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    setSigningOut(true);
    try {
      await apiMutate("/auth/logout", "POST");
    } catch (error) {
      if (!(error instanceof ApiError && error.status===401)) {
        setSigningOut(false);
        window.alert("تعذّر تسجيل الخروج. حاول مرة أخرى.");
        return;
      }
    }
    sessionChanged();
    location.replace("/");
  }

  return (
    <main dir="rtl" className="dashboard-page min-h-screen bg-[#f6f7f9] text-ink">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-72 shrink-0 border-l border-ink/10 bg-white p-6 lg:flex lg:flex-col">
          <Link href="/" className="text-2xl font-black tracking-tight text-ink">
            MAHARAT<span className="text-coral">.</span>
          </Link>
          <nav className="mt-10 space-y-2" aria-label={`قائمة ${config.label}`}>
            {links.map((item) => {
              // Sub-pages (e.g. /student/book/<tutor>) keep their section highlighted; the overview link matches exactly.
              const active = item.href === pathname || (item.href !== "/" + role && pathname.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold ${active ? "bg-ink text-white" : "text-ink/60 hover:bg-sand"}`}
                >
                  <span className={`h-2 w-2 rounded-full ${active ? "bg-coral" : "bg-ink/20"}`} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          {user ? (
            <div className="mt-auto rounded-2xl border border-ink/10 p-4">
              <p className="truncate text-xs text-ink/45" dir="ltr">{user.email}</p>
              <button onClick={logout} disabled={signingOut} className="mt-3 w-full rounded-lg bg-sand px-3 py-2 text-sm font-bold disabled:opacity-60">
                {signingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
              </button>
            </div>
          ) : null}
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex items-center justify-between border-b border-ink/10 bg-white px-3 py-2 gap-2 sm:px-8 lg:py-4"><MobileMenu items={links} title={"لوحة "+config.label}/>
            <Link href="/" dir="ltr" className="ml-auto font-black lg:invisible">MAHARAT<span className="text-coral">.</span></Link>
            {user ? (
              <div className="flex items-center gap-3">
                <button onClick={logout} disabled={signingOut} className="rounded-full border border-ink/10 min-h-11 px-3 py-1.5 text-xs font-bold lg:hidden">خروج</button>
                <div className="hidden text-left min-[410px]:block">
                  <p className="max-w-20 truncate text-sm font-black sm:max-w-60">{user.displayName}</p>
                  <p className="text-xs text-ink/45">حساب {config.label}</p>
                </div>
                <Link href="/account" aria-label="الملف الشخصي والأمان"><Avatar user={account ?? user}/></Link>
              </div>
            ) : null}
          </header>

          <div className="px-3 py-5 sm:px-8 sm:py-9">
            <div className="mb-7">
              <p className="mb-2 text-sm font-bold text-teal">لوحة {config.label}</p>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
              <p className="mt-2 text-sm leading-6 text-ink/55">{subtitle}</p>
            </div>
            <nav aria-label="اختصارات اللوحة" className="-mt-3 mb-5 grid grid-cols-3 gap-1 rounded-2xl border border-ink/5 bg-white p-1 shadow-sm lg:hidden">
              {config.links.slice(0,3).map((item,index)=>{
                const active=pathname===item.href || (index>0 && pathname.startsWith(item.href+"/"));
                const label=role==="admin"?["الرئيسية","الطلبات","المستخدمون"][index]:["الرئيسية","مواعيدي","كورساتي"][index];
                return <Link key={item.href} href={item.href} aria-current={active?"page":undefined} className="grid min-h-11 place-items-center rounded-xl text-sm font-bold aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>;
              })}
            </nav>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export function StatCard({ label, value, detail, tone = "white" }: { label: string; value: string; detail: string; tone?: "white" | "dark" | "coral" }) {
  const styles = tone === "dark" ? "bg-ink text-white" : tone === "coral" ? "bg-coral text-white" : "bg-white text-ink";
  return (
    <article className={`min-w-0 break-words rounded-3xl p-4 shadow-sm sm:p-6 ${styles}`}>
      <p className={`text-sm font-bold ${tone === "white" ? "text-ink/45" : "text-white/65"}`}>{label}</p>
      <p className="mt-3 text-3xl font-black">{value}</p>
      <p className={`mt-2 text-xs ${tone === "white" ? "text-ink/45" : "text-white/65"}`}>{detail}</p>
    </article>
  );
}

export function Panel({ id, title, hint, action, children }: { id?: string; title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="min-w-0 scroll-mt-6 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black">{title}</h2>
        <div className="flex items-center gap-3">
          {hint ? <span className="text-xs font-bold text-teal">{hint}</span> : null}
          {action}
        </div>
      </div>
      {children}
    </section>
  );
}

export function StatSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((index) => <div key={index} className="h-[132px] animate-pulse rounded-3xl bg-white" />)}
    </div>
  );
}

const dashboardPaths: Record<string, string> = { STUDENT: "/student", TUTOR: "/tutor", ADMIN: "/admin" };

export function AccessNotice({ state, actualRole }: { state: "unauthorized" | "forbidden" | "error" | "wrong-role"; actualRole?: string }) {
  if (state === "error") {
    return <div className="rounded-3xl bg-rose-50 p-6 text-sm font-bold text-rose-700">تعذر الاتصال بالـAPI. تأكد من تشغيل الخادم ثم أعد تحميل الصفحة.</div>;
  }
  const target = actualRole ? dashboardPaths[actualRole] : undefined;
  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm">
      <p className="font-bold text-amber-900">
        {state === "unauthorized" ? "سجّل الدخول لعرض هذه اللوحة." : "هذه اللوحة غير متاحة لحسابك الحالي."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {state === "wrong-role" && target ? <Link href={target} className="rounded-full bg-ink px-5 py-2 font-bold text-white">انتقل إلى لوحتك</Link> : null}
        <Link href="/login" className={`rounded-full px-5 py-2 font-bold ${state === "wrong-role" ? "bg-white" : "bg-ink text-white"}`}>تسجيل الدخول بحساب آخر</Link>
      </div>
    </div>
  );
}

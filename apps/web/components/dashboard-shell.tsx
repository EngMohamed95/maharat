"use client";
import {
  LayoutGrid,
  CalendarDays,
  BookOpen,
  Users,
  Search,
  ShieldCheck,
  Activity,
  UserRound,
  House,
  ClipboardCheck,
  Clock,
  Settings,
  Video,
  MessageSquare,
  FileText,
  Receipt,
  Tag,
  Wallet,
  BadgeCheck,
  Scale,
} from "lucide-react";
import { Brand, Language, useText } from "./ui";

import { MobileMenu } from "./mobile-menu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LessonAlerts } from "./lesson-alerts";
import { AccountMenu, teachesOnly, useAccount } from "./account";

export type DashboardRole = "student" | "tutor" | "admin";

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
  const tx = useText();
  const roleConfig = {
    student: {
      label: tx("الطالب", "Student"),
      accent: "bg-coral",
      links: [
        { label: tx("نظرة عامة", "Overview"), href: "/student" },
        { label: tx("حجوزاتي ومواعيدي", "My bookings"), href: "/student/lessons" },
        { label: tx("كورساتي", "My courses"), href: "/student/courses" },
        { label: tx("الكورسات الجماعية", "Group courses"), href: "/student/groups" },
        { label: tx("احجز درسًا", "Book a lesson"), href: "/student/book" },
        { label: tx("الرسائل", "Messages"), href: "/student/messages" },
        { label: tx("الواجبات والملفات", "Assignments & files"), href: "/student/learning" },
        { label: tx("الفواتير والباقات", "Invoices & packages"), href: "/student/invoices" },
      ],
    },
    tutor: {
      label: tx("المعلّم", "Tutor"),
      accent: "bg-teal",
      links: [
        { label: tx("الرئيسية", "Home"), href: "/tutor" },
        { label: tx("جدول المواعيد", "Schedule"), href: "/tutor#schedule" },
        { label: tx("الحجوزات", "Bookings"), href: "/tutor/lessons" },
        { label: tx("مواعيد العمل", "Availability"), href: "/tutor/availability" },
        { label: tx("الكورسات", "Courses"), href: "/tutor/courses" },
        { label: tx("طلابي وملفاتي", "Students & files"), href: "/tutor/students" },
        { label: tx("الرسائل", "Messages"), href: "/tutor/messages" },
        { label: tx("الأسعار والباقات", "Pricing & packages"), href: "/tutor/pricing" },
        { label: tx("المحفظة والاشتراك", "Wallet & subscription"), href: "/tutor/wallet" },
        { label: tx("الملف والتوثيق", "Profile & verification"), href: "/tutor/verification" },
        { label: tx("الحساب", "Account"), href: "/account" },
        { label: tx("الإعدادات", "Settings"), href: "/account#security" },
      ],
    },
    admin: {
      label: tx("الإدارة", "Admin"),
      accent: "bg-ink",
      links: [
        { label: tx("نظرة عامة", "Overview"), href: "/admin" },
        { label: tx("طلبات المعلّمين", "Tutor applications"), href: "/admin/applications" },
        { label: tx("المستخدمون", "Users"), href: "/admin/users" },
        { label: tx("الحجوزات", "Bookings"), href: "/admin/bookings" },
        { label: tx("التوثيق والجودة", "Verification"), href: "/admin/verification" },
        { label: tx("المالية والتسويات", "Finance"), href: "/admin/finance" },
        { label: tx("النزاعات", "Disputes"), href: "/admin/disputes" },
        { label: tx("الباقات والمحتوى", "Plans & settings"), href: "/admin/settings" },
        { label: tx("سجل النشاط", "Activity log"), href: "/admin/activity" },
      ],
    },
  } satisfies Record<DashboardRole, { label: string; accent: string; links: { label: string; href: string }[] }>;
  const config = roleConfig[role];
  const area = tx("لوحة " + config.label, config.label + " dashboard");
  const { account } = useAccount();
  const links =
    role === "tutor"
      ? [...config.links]
      : [...config.links, { label: tx("الملف الشخصي والأمان", "Profile & security"), href: "/account" }];
  if (role === "student" && account?.roles.includes("TUTOR"))
    links.push({ label: tx("لوحة المعلّم", "Tutor dashboard"), href: "/tutor" });
  if (role === "tutor" && account?.roles.includes("STUDENT") && !teachesOnly(account))
    links.push({ label: tx("لوحة الطالب", "Student dashboard"), href: "/student" });
  const pathname = usePathname();
  const overview = pathname === "/" + role;
  const [hash, setHash] = useState("");
  useEffect(() => {
    const sync = () => setHash(location.hash);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [pathname]);
  const current = (href: string) =>
    href.includes("#")
      ? href === pathname + hash
      : (href === pathname && !links.some((l) => l.href === pathname + hash && hash)) ||
        (href !== "/" + role && pathname.startsWith(href + "/"));
  return (
    <main data-role={role} data-overview={overview} className="dashboard-page min-h-screen bg-[#f6f7f9] text-ink">
      <div className="flex min-h-screen w-full">
        <aside className="hidden w-72 shrink-0 border-ink/10 bg-white p-6 lg:flex lg:flex-col">
          <Brand />
          <nav className="mt-10 space-y-2" aria-label={`${tx("قائمة ", "Menu ")}${config.label}`}>
            {links.map((item) => {
              const Icon =
                (
                  {
                    lessons: ClipboardCheck,
                    availability: Clock,
                    "tutor#schedule": CalendarDays,
                    "account#security": Settings,
                    tutor: House,
                    admin: House,
                    student: House,
                    courses: BookOpen,
                    students: Users,
                    messages: MessageSquare,
                    learning: FileText,
                    invoices: Receipt,
                    pricing: Tag,
                    wallet: Wallet,
                    verification: BadgeCheck,
                    finance: Wallet,
                    disputes: Scale,
                    settings: Settings,
                    groups: Users,
                    book: Search,
                    applications: ShieldCheck,
                    activity: Activity,
                    users: Users,
                    bookings: CalendarDays,
                    account: UserRound,
                  } as Record<string, typeof LayoutGrid>
                )[item.href.split("/").pop()!] ?? LayoutGrid;
              // Sub-pages (e.g. /student/book/<tutor>) keep their section highlighted; the overview link matches exactly.
              const active = current(item.href);
              return (
                <Link
                  key={item.href}
                  onClick={() => setHash(item.href.includes("#") ? "#" + item.href.split("#")[1] : "")}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold ${active ? "bg-ink text-white" : "text-ink/60 hover:bg-sand"}`}
                >
                  <Icon size={20} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex items-center justify-between border-b border-ink/10 bg-white px-3 py-2 gap-2 sm:px-8 lg:py-4">
            <MobileMenu items={links} title={area} />
            <div className="lg:hidden">
              <Brand />
            </div>
            {overview ? (
              <h1 className="bar-title">{title}</h1>
            ) : (
              <strong className="hidden lg:block">{config.label}</strong>
            )}
            {user && role === "tutor" && overview && (
              <Link href="/tutor/lessons" className="btn manage">
                <CalendarDays size={20} />
                {tx("إدارة المواعيد", "Manage lessons")}
              </Link>
            )}
            <Language />
            {user && role !== "admin" && <LessonAlerts />}
            {account && (
              <div className="bar-account">
                <AccountMenu />
              </div>
            )}
          </header>

          <div className="px-3 py-5 sm:px-8 sm:py-9">
            {!overview && (
              <div className="mb-7">
                <p className="mb-2 text-sm font-bold text-teal">{area}</p>
                <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
                <p className="mt-2 text-sm leading-6 text-ink/55">{subtitle}</p>
              </div>
            )}
            {overview && (
              <div className="mobile-heading">
                <strong>{title}</strong>
                {role === "tutor" && user && (
                  <Link className="btn" href="/tutor/lessons">
                    {tx("إدارة المواعيد", "Manage lessons")}
                  </Link>
                )}
              </div>
            )}
            <nav
              aria-label={tx("اختصارات اللوحة", "Dashboard shortcuts")}
              className="-mt-3 mb-5 grid grid-cols-3 gap-1 rounded-2xl border border-ink/5 bg-white p-1 shadow-sm lg:hidden"
            >
              {config.links.slice(0, 3).map((item, index) => {
                const active = current(item.href);
                const label =
                  role === "tutor"
                    ? item.label
                    : role === "admin"
                      ? [tx("الرئيسية", "Home"), tx("الطلبات", "Applications"), tx("المستخدمون", "Users")][index]
                      : [tx("الرئيسية", "Home"), tx("مواعيدي", "Schedule"), tx("كورساتي", "My courses")][index];
                return (
                  <Link
                    key={item.href}
                    onClick={() => setHash(item.href.includes("#") ? "#" + item.href.split("#")[1] : "")}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="grid min-h-11 place-items-center rounded-xl text-sm font-bold aria-[current=page]:bg-ink aria-[current=page]:text-white"
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export function StatCard({
  label,
  value,
  detail,
  tone = "white",
  icon: Icon = Video,
}: {
  label: string;
  value: string;
  detail: string;
  icon?: typeof Video;
  tone?: "white" | "dark" | "coral";
}) {
  return (
    <article className={"kpi " + tone}>
      <i>
        <Icon size={26} />
      </i>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

export function Panel({
  id,
  title,
  hint,
  action,
  children,
}: {
  id?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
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
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="h-[132px] animate-pulse rounded-3xl bg-white" />
      ))}
    </div>
  );
}

const dashboardPaths: Record<string, string> = { STUDENT: "/student", TUTOR: "/tutor", ADMIN: "/admin" };

export function AccessNotice({
  state,
  actualRole,
}: {
  state: "unauthorized" | "forbidden" | "error" | "wrong-role";
  actualRole?: string;
}) {
  const tx = useText();
  if (state === "error") {
    return (
      <div className="rounded-3xl bg-rose-50 p-6 text-sm font-bold text-rose-700">
        {tx(
          "تعذر الاتصال بالـAPI. تأكد من تشغيل الخادم ثم أعد تحميل الصفحة.",
          "Unable to connect. Reload the page.",
        )}
      </div>
    );
  }
  const target = actualRole ? dashboardPaths[actualRole] : undefined;
  return (
    <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm">
      <p className="font-bold text-amber-900">
        {state === "unauthorized"
          ? tx("سجّل الدخول لعرض هذه اللوحة.", "Sign in to see this dashboard.")
          : tx("هذه اللوحة غير متاحة لحسابك الحالي.", "Your current account cannot access this dashboard.")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {state === "wrong-role" && target ? (
          <Link href={target} className="rounded-full bg-ink px-5 py-2 font-bold text-white">
            {tx("انتقل إلى لوحتك", "Go to dashboard")}
          </Link>
        ) : null}
        <Link
          href="/login"
          className={`rounded-full px-5 py-2 font-bold ${state === "wrong-role" ? "bg-white" : "bg-ink text-white"}`}
        >
          {tx("تسجيل الدخول بحساب آخر", "Use another account")}
        </Link>
      </div>
    </div>
  );
}

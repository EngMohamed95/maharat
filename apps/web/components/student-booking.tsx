"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AccountMenu, dashboardRole, useAccount } from "./account";
import { BookingForm } from "./booking-form";
import { DashboardShell } from "./dashboard-shell";
import { TutorExplorer } from "./tutor-explorer";

/** Tutor directory inside the student dashboard, so booking never leaves it. */
export function StudentTutorDirectory() {
  const { account } = useAccount();
  return (
    <DashboardShell role="student" title="احجز درسًا" subtitle="اختر المعلّم والكورس، ثم الموعد المناسب لك." user={account}>
      <TutorExplorer base="/student/book/" embedded />
    </DashboardShell>
  );
}

/** One tutor's profile and booking form inside the student dashboard. */
export function StudentBookTutor({ id, course }: { id: string; course?: string }) {
  const { account } = useAccount();
  return (
    <DashboardShell role="student" title="حجز درس" subtitle="اختر الكورس والمدة والموعد ثم أكّد الحجز." user={account}>
      <Link href="/student/book" className="mb-5 inline-block font-bold text-teal">→ كل المعلّمين</Link>
      <BookingForm key={id + course} id={id} initialCourse={course} directory="/student/book" />
    </DashboardShell>
  );
}

/**
 * Public tutor page (/tutors/<id>). Visitors see it on the public site; a signed-in student is sent to the same
 * booking inside the student dashboard, and other signed-in accounts see it inside their own dashboard.
 */
export function TutorPageRoute({ id, course }: { id: string; course?: string }) {
  const { account } = useAccount();
  const router = useRouter();
  const student = account?.roles.includes("STUDENT");
  useEffect(() => {
    if (student) router.replace("/student/book/" + id + (course ? "?course=" + encodeURIComponent(course) : "") + location.hash);
  }, [student, id, course, router]);

  if (account === undefined || student) return <p className="mt-20 text-center text-ink/60">جارٍ التحميل…</p>;
  const form = <BookingForm key={id + course} id={id} initialCourse={course} />;
  if (account) {
    return <DashboardShell role={dashboardRole(account)} title="ملف المعلّم" subtitle="الحجز متاح بحساب طالب." user={account}>{form}</DashboardShell>;
  }
  return <PublicFrame>{form}</PublicFrame>;
}

function PublicFrame({ children }: { children: ReactNode }) {
  return <main dir="rtl" className="mx-auto min-h-screen max-w-5xl px-4 py-10">
    <div className="mb-8 flex items-center justify-between"><Link href="/#tutors" className="font-bold text-teal">→ كل المعلّمين</Link><AccountMenu/></div>
    {children}
  </main>;
}

"use client";
import { Brand, Language, useText } from "./ui";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AccountMenu, dashboardRole, teachesOnly, useAccount } from "./account";
import { BookingForm } from "./booking-form";
import { DashboardShell } from "./dashboard-shell";
import { TutorExplorer } from "./tutor-explorer";

/** Tutor directory inside the student dashboard, so booking never leaves it. */
export function StudentTutorDirectory() {
  const tx = useText();
  const { account } = useAccount();
  return (
    <DashboardShell
      role="student"
      title={tx("احجز درسًا", "Book a lesson")}
      subtitle={tx("اختر المعلّم والكورس، ثم الموعد المناسب لك.", "Pick a tutor and course, then choose a time.")}
      user={account}
    >
      <TutorExplorer base="/student/book/" embedded />
    </DashboardShell>
  );
}

/** One tutor's profile and booking form inside the student dashboard. */
export function StudentBookTutor({ id, course }: { id: string; course?: string }) {
  const tx = useText();
  const { account } = useAccount();
  return (
    <DashboardShell
      role="student"
      title={tx("حجز درس", "Book a lesson")}
      subtitle={tx("اختر الكورس والمدة والموعد ثم أكّد الحجز.", "Select course, length and time, then confirm.")}
      user={account}
    >
      <Link href="/student/book" className="mb-5 inline-block font-bold text-teal">
        {tx("→ كل المعلّمين", "← All tutors")}
      </Link>
      <BookingForm key={id + course} id={id} initialCourse={course} directory="/student/book" />
    </DashboardShell>
  );
}

/**
 * Public tutor page (/tutors/<id>). Visitors see it on the public site; a signed-in student is sent to the same
 * booking inside the student dashboard, and other signed-in accounts see it inside their own dashboard.
 */
export function TutorPageRoute({ id, course }: { id: string; course?: string }) {
  const tx = useText();
  const { account } = useAccount();
  const router = useRouter();
  const student = account?.roles.includes("STUDENT") && !teachesOnly(account);
  useEffect(() => {
    if (student)
      router.replace(
        "/student/book/" + id + (course ? "?course=" + encodeURIComponent(course) : "") + location.hash,
      );
  }, [student, id, course, router]);

  if (account === undefined || student)
    return <p className="mt-20 text-center text-ink/60">{tx("جارٍ التحميل…", "Loading…")}</p>;
  const form = <BookingForm key={id + course} id={id} initialCourse={course} />;
  if (account) {
    return (
      <DashboardShell
        role={dashboardRole(account)}
        title={tx("ملف المعلّم", "Tutor profile")}
        subtitle={tx("الحجز متاح بحساب طالب.", "A student account is required.")}
        user={account}
      >
        {form}
      </DashboardShell>
    );
  }
  return <PublicFrame>{form}</PublicFrame>;
}

function PublicFrame({ children }: { children: ReactNode }) {
  const tx = useText();
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-4">
      <div className="profile-nav">
        <Brand />
        <Link href="/#tutors" className="font-bold text-teal">
          {tx("→ كل المعلّمين", "← All tutors")}
        </Link>
        <Language />
        <AccountMenu />
      </div>
      {children}
    </main>
  );
}

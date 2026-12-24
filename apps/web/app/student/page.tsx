"use client";
import { Video, Clock, Users, Coins } from "lucide-react";
import { Schedule } from "../../components/calendar";
import { useText } from "../../components/ui";

import Link from "next/link";
import { AccessNotice, DashboardShell, Panel, StatCard, StatSkeleton } from "../../components/dashboard-shell";
import { useDashboard } from "../../components/use-dashboard";
import { formatDateTime, formatMoneyList, formatRelative } from "../../lib/api";

export default function StudentDashboard() {
  const tx = useText();
  const { state, data, actualRole } = useDashboard("STUDENT");
  const firstName = data?.user.displayName.split(" ")[0];
  const stats = data?.stats;

  return (
    <DashboardShell
      role="student"
      title={firstName ? `${tx("أهلاً يا ", "Welcome, ")}${firstName} 👋` : tx("لوحة الطالب", "Student dashboard")}
      subtitle={tx(
        "تابع دروسك القادمة وتقدّمك التعليمي من مكان واحد.",
        "Track your next lessons and learning progress.",
      )}
      user={data?.user}
    >
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Video}
              label={tx("الدروس القادمة", "Upcoming lessons")}
              value={String(stats.upcomingLessons)}
              detail={
                stats.nextLesson
                  ? `${tx("أقرب درس ", "Next lesson ")}${formatRelative(stats.nextLesson.startsAt)}`
                  : tx("لا توجد دروس محجوزة", "No bookings yet")
              }
              tone="coral"
            />
            <StatCard
              icon={Clock}
              label={tx("ساعات التعلّم", "Learning hours")}
              value={(stats.learningMinutes / 60).toFixed(1)}
              detail={`${stats.completedLessons}${tx(" درسًا مكتملًا", " completed lessons")}`}
            />
            <StatCard
              icon={Users}
              label={tx("معلّموك", "Your tutors")}
              value={String(stats.distinctTutors)}
              detail={tx("معلّمون حجزت معهم", "Tutors booked")}
            />
            <StatCard
              icon={Coins}
              label={tx("إجمالي المدفوع", "Total paid")}
              value={formatMoneyList(stats.spent)}
              detail={tx("دفع تجريبي محلي", "Local test payment")}
              tone="dark"
            />
          </div>
          <div className="overview-body">
            <Panel
              title={tx("الدرس القادم", "Next lesson")}
              action={
                <Link href="/student/lessons" className="text-xs font-bold text-teal">
                  {tx("كل حجوزاتي ←", "All bookings →")}
                </Link>
              }
            >
              {stats.nextLesson ? (
                <div className="rounded-2xl bg-sand p-5">
                  <p className="text-sm text-ink/50">{tx("مع", "with")}</p>
                  <p className="mt-1 text-2xl font-black">{stats.nextLesson.tutorName}</p>
                  <p className="mt-3 text-sm font-bold text-teal">{formatDateTime(stats.nextLesson.startsAt)}</p>
                  <Link
                    href={"/lessons/" + stats.nextLesson.id}
                    className="mt-4 inline-block rounded-full bg-ink px-5 py-2 text-sm font-bold text-white"
                  >
                    {tx("تفاصيل الدرس والفصل", "Lesson and classroom")}
                  </Link>
                </div>
              ) : (
                <div className="rounded-2xl bg-sand p-5 text-sm leading-6 text-ink/60">
                  {tx(" لا يوجد درس محجوز حاليًا. ", " No lessons booked yet. ")}
                  <Link
                    href="/student/book"
                    className="mt-4 block rounded-full bg-ink px-5 py-2.5 text-center font-black text-white"
                  >
                    {tx("احجز درسك الأول", "Book your first lesson")}
                  </Link>
                </div>
              )}
            </Panel>
            <Schedule role="student" />
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

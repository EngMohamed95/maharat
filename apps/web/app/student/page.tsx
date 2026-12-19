"use client";

import Link from "next/link";
import { AccessNotice, DashboardShell, Panel, StatCard, StatSkeleton } from "../../components/dashboard-shell";
import { useDashboard } from "../../components/use-dashboard";
import { formatDateTime, formatMoneyList, formatRelative } from "../../lib/api";

export default function StudentDashboard() {
  const { state, data, actualRole } = useDashboard("STUDENT");
  const firstName = data?.user.displayName.split(" ")[0];
  const stats = data?.stats;

  return (
    <DashboardShell
      role="student"
      title={firstName ? `أهلاً يا ${firstName} 👋` : "لوحة الطالب"}
      subtitle="تابع دروسك القادمة وتقدّمك التعليمي من مكان واحد."
      user={data?.user}
    >
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="الدروس القادمة"
              value={String(stats.upcomingLessons)}
              detail={stats.nextLesson ? `أقرب درس ${formatRelative(stats.nextLesson.startsAt)}` : "لا توجد دروس محجوزة"}
              tone="coral"
            />
            <StatCard label="ساعات التعلّم" value={(stats.learningMinutes / 60).toFixed(1)} detail={`${stats.completedLessons} درسًا مكتملًا`} />
            <StatCard label="معلّموك" value={String(stats.distinctTutors)} detail="معلّمون حجزت معهم" />
            <StatCard label="إجمالي المدفوع" value={formatMoneyList(stats.spent)} detail="دفع تجريبي محلي" tone="dark" />
          </div>
          <div className="mt-6 max-w-xl">
            <Panel title="الدرس القادم" action={<Link href="/student/lessons" className="text-xs font-bold text-teal">كل حجوزاتي ←</Link>}>
              {stats.nextLesson ? (
                <div className="rounded-2xl bg-sand p-5">
                  <p className="text-sm text-ink/50">مع</p>
                  <p className="mt-1 text-2xl font-black">{stats.nextLesson.tutorName}</p>
                  <p className="mt-3 text-sm font-bold text-teal">{formatDateTime(stats.nextLesson.startsAt)}</p>
                  <Link href={"/lessons/"+stats.nextLesson.id} className="mt-4 inline-block rounded-full bg-ink px-5 py-2 text-sm font-bold text-white">تفاصيل الدرس والفصل</Link>
                </div>
              ) : (
                <div className="rounded-2xl bg-sand p-5 text-sm leading-6 text-ink/60">
                  لا يوجد درس محجوز حاليًا.
                  <Link href="/#tutors" className="mt-4 block rounded-full bg-ink px-5 py-2.5 text-center font-black text-white">احجز درسك الأول</Link>
                </div>
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

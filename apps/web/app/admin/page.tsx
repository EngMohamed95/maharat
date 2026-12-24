"use client";
import { Users, GraduationCap, CalendarDays, Coins } from "lucide-react";
import { useText } from "../../components/ui";

import Link from "next/link";
import { useState } from "react";
import { ActivityFeed, TutorApplications } from "../../components/admin-panels";
import { AccessNotice, DashboardShell, Panel, StatCard, StatSkeleton } from "../../components/dashboard-shell";
import { AdminBookings } from "../../components/admin-bookings";
import { useDashboard } from "../../components/use-dashboard";
import { formatMoneyList } from "../../lib/api";

export default function AdminDashboard() {
  const tx = useText();
  const { state, data, actualRole, reload } = useDashboard("ADMIN");
  const [refreshKey, setRefreshKey] = useState(0);
  const stats = data?.stats;
  const refresh = () => {
    reload();
    setRefreshKey((key) => key + 1);
  };

  return (
    <DashboardShell
      role="admin"
      title={tx("نظرة عامة على المنصة", "Platform overview")}
      subtitle={tx(
        "مؤشرات التشغيل وطلبات المعلّمين والنشاط الأخير من قاعدة البيانات.",
        "Operations, tutor applications and recent activity.",
      )}
      user={data?.user}
    >
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <div className="kpis grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Users}
              label={tx("المستخدمون النشطون", "Active users")}
              value={stats.totalUsers.toLocaleString("en-US")}
              detail={`+${stats.newUsersThisWeek}${tx(" هذا الأسبوع", " this week")}`}
              tone="dark"
            />
            <StatCard
              icon={GraduationCap}
              label={tx("معلّمون معتمدون", "Approved tutors")}
              value={String(stats.activeTutors)}
              detail={`${stats.pendingApplications}${tx(" طلبًا قيد المراجعة", " pending applications")}`}
            />
            <StatCard
              icon={CalendarDays}
              label={tx("حجوزات اليوم", "Bookings today")}
              value={String(stats.bookingsToday)}
              detail={
                stats.completionRate === null
                  ? tx("لا توجد دروس منتهية بعد", "No lessons have ended yet")
                  : `${tx("معدل الإكمال ", "Completion rate ")}${stats.completionRate}%`
              }
              tone="coral"
            />
            <StatCard
              icon={Coins}
              label={tx("حجم المنصة", "Gross volume")}
              value={formatMoneyList(stats.grossVolume)}
              detail={`${tx("عمولة ", "Fees ")}${formatMoneyList(stats.grossVolume.map((row) => ({ currency: row.currency, amountMinor: row.platformFeeMinor })))}${tx(" · بيانات دفع تجريبية", " · Test payments")}`}
            />
          </div>
          {stats.completionRate !== null && (
            <section className="card mt-6">
              <strong>
                {tx("معدل الإكمال", "Completion rate")} · {stats.completionRate}%
              </strong>
              <progress
                aria-label={tx("معدل الإكمال", "Completion rate")}
                value={stats.completionRate}
                max="100"
              />
            </section>
          )}
          <div className="mt-6 grid gap-6 admin-overview">
            <Panel
              id="applications"
              title={tx("طلبات انضمام المعلّمين", "Tutor applications")}
              hint={`${stats.pendingApplications}${tx(" طلبًا مفتوحًا", " open requests")}`}
              action={
                <Link href="/admin/applications" className="text-xs font-bold text-teal">
                  {tx("كل الطلبات ←", "All applications →")}
                </Link>
              }
            >
              <TutorApplications onChange={refresh} />
            </Panel>
            <Panel
              id="activity"
              title={tx("سجل النشاط", "Activity log")}
              action={
                <Link href="/admin/activity" className="text-xs font-bold text-teal">
                  {tx("السجل الكامل ←", "Full log →")}
                </Link>
              }
            >
              <ActivityFeed refreshKey={refreshKey} />
            </Panel>
          </div>
          <div className="mt-6">
            <Panel
              id="bookings"
              title={tx("أحدث الحجوزات", "Recent bookings")}
              action={
                <Link href="/admin/bookings" className="text-xs font-bold text-teal">
                  {tx("إدارة الحجوزات ←", "Manage bookings →")}
                </Link>
              }
            >
              <AdminBookings onChange={refresh} />
            </Panel>
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

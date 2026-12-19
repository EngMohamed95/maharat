"use client";

import Link from "next/link";
import { useState } from "react";
import { ActivityFeed, TutorApplications } from "../../components/admin-panels";
import { AccessNotice, DashboardShell, Panel, StatCard, StatSkeleton } from "../../components/dashboard-shell";
import { AdminBookings } from "../../components/admin-bookings";
import { useDashboard } from "../../components/use-dashboard";
import { formatMoneyList } from "../../lib/api";

export default function AdminDashboard() {
  const { state, data, actualRole, reload } = useDashboard("ADMIN");
  const [refreshKey, setRefreshKey] = useState(0);
  const stats = data?.stats;
  const refresh = () => {
    reload();
    setRefreshKey((key) => key + 1);
  };

  return (
    <DashboardShell role="admin" title="نظرة عامة على المنصة" subtitle="مؤشرات التشغيل وطلبات المعلّمين والنشاط الأخير من قاعدة البيانات." user={data?.user}>
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="المستخدمون النشطون" value={stats.totalUsers.toLocaleString("en-US")} detail={`+${stats.newUsersThisWeek} هذا الأسبوع`} tone="dark" />
            <StatCard label="معلّمون معتمدون" value={String(stats.activeTutors)} detail={`${stats.pendingApplications} طلبًا قيد المراجعة`} />
            <StatCard label="حجوزات اليوم" value={String(stats.bookingsToday)} detail={stats.completionRate === null ? "لا توجد دروس منتهية بعد" : `معدل الإكمال ${stats.completionRate}%`} tone="coral" />
            <StatCard
              label="حجم المنصة"
              value={formatMoneyList(stats.grossVolume)}
              detail={`عمولة ${formatMoneyList(stats.grossVolume.map((row) => ({ currency: row.currency, amountMinor: row.platformFeeMinor })))} · بيانات دفع تجريبية`}
            />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
            <Panel id="applications" title="طلبات انضمام المعلّمين" hint={`${stats.pendingApplications} طلبًا مفتوحًا`} action={<Link href="/admin/applications" className="text-xs font-bold text-teal">كل الطلبات ←</Link>}>
              <TutorApplications onChange={refresh} />
            </Panel>
            <Panel id="activity" title="سجل النشاط" action={<Link href="/admin/activity" className="text-xs font-bold text-teal">السجل الكامل ←</Link>}>
              <ActivityFeed refreshKey={refreshKey} />
            </Panel>
          </div>
          <div className="mt-6">
            <Panel id="bookings" title="أحدث الحجوزات" action={<Link href="/admin/bookings" className="text-xs font-bold text-teal">إدارة الحجوزات ←</Link>}>
              <AdminBookings onChange={refresh} />
            </Panel>
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

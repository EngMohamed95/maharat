"use client";

import { AccessNotice, DashboardShell, Panel, StatCard, StatSkeleton } from "../../components/dashboard-shell";
import { useDashboard } from "../../components/use-dashboard";
import { formatMoneyList } from "../../lib/api";

const checklistLabels: Record<string, string> = {
  headline: "عنوان تعريفي واضح",
  biography: "نبذة تفصيلية (50 حرفًا على الأقل)",
  rate: "سعر الساعة",
  languages: "لغة تدريس واحدة على الأقل",
  availability: "أوقات إتاحة أسبوعية",
  approved: "اعتماد الملف من الإدارة",
};

const profileStatusLabels: Record<string, string> = {
  DRAFT: "مسودة",
  PENDING_APPROVAL: "بانتظار الاعتماد",
  APPROVED: "معتمد وظاهر للطلاب",
  REJECTED: "مرفوض",
  SUSPENDED: "موقوف",
};

export default function TutorDashboard() {
  const { state, data, actualRole } = useDashboard("TUTOR");
  const stats = data?.stats;

  return (
    <DashboardShell
      role="tutor"
      title={data ? `مرحبًا يا ${data.user.displayName.split(" ")[0]}` : "لوحة المعلّم"}
      subtitle={stats ? (stats.todayLessons ? `لديك ${stats.todayLessons} من الدروس اليوم.` : "لا توجد دروس مجدولة اليوم.") : "جدولك وطلابك وأرباحك في مكان واحد."}
      user={data?.user}
    >
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="دروس اليوم" value={String(stats.todayLessons)} detail={`إجمالي ${stats.todayMinutes} دقيقة · ${stats.upcomingLessons} قادمة`} tone="dark" />
            <StatCard label="طلاب نشطون" value={String(stats.activeStudents)} detail="طلاب لديهم دروس مؤكدة أو مكتملة" />
            <StatCard label="تقييم الملف" value={stats.averageRating?.toFixed(1) ?? "جديد"} detail={`من ${stats.reviewCount} مراجعة`} />
            <StatCard label="أرباح الشهر" value={formatMoneyList(stats.monthEarnings)} detail="بعد عمولة المنصة" tone="coral" />
          </div>
          <div className="mt-6 max-w-xl">
            <Panel title="اكتمال الملف" hint={stats.profileStatus ? profileStatusLabels[stats.profileStatus] : undefined}>
              <div className="grid place-items-center py-3">
                <div
                  className="grid h-36 w-36 place-items-center rounded-full"
                  style={{ background: `conic-gradient(#177e89 ${stats.profileCompleteness * 3.6}deg, #fff8ed 0deg)` }}
                >
                  <div className="grid h-[108px] w-[108px] place-items-center rounded-full bg-white text-center">
                    <div><p className="text-3xl font-black">{stats.profileCompleteness}%</p><p className="text-xs text-ink/45">مكتمل</p></div>
                  </div>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {stats.profileChecklist.map((item) => (
                  <li key={item.key} className="flex items-center gap-2">
                    <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-black ${item.done ? "bg-teal text-white" : "bg-ink/10 text-ink/40"}`}>{item.done ? "✓" : ""}</span>
                    <span className={item.done ? "text-ink/70" : "font-bold"}>{checklistLabels[item.key] ?? item.key}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

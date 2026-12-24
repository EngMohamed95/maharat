"use client";
import { TutorOverview } from "../../components/tutor-week";
import { Schedule } from "../../components/calendar";
import { useText } from "../../components/ui";
import { localText } from "../../lib/locale";

import { AccessNotice, DashboardShell, Panel, StatSkeleton } from "../../components/dashboard-shell";
import { useDashboard } from "../../components/use-dashboard";

const checklistLabels: Record<string, string> = {
  headline: localText("عنوان تعريفي واضح", "Clear headline"),
  biography: localText("نبذة تفصيلية (50 حرفًا على الأقل)", "Detailed bio (50 characters minimum)"),
  rate: localText("سعر الساعة", "Hourly rate"),
  languages: localText("لغة تدريس واحدة على الأقل", "At least one teaching language"),
  availability: localText("أوقات إتاحة أسبوعية", "Weekly availability"),
  approved: localText("اعتماد الملف من الإدارة", "Admin approval"),
};

const profileStatusLabels: Record<string, string> = {
  DRAFT: localText("مسودة", "Draft"),
  PENDING_APPROVAL: localText("بانتظار الاعتماد", "Pending approval"),
  APPROVED: localText("معتمد وظاهر للطلاب", "Published"),
  REJECTED: localText("مرفوض", "Declined"),
  SUSPENDED: localText("موقوف", "Suspended"),
};

export default function TutorDashboard() {
  const tx = useText();
  const { state, data, actualRole } = useDashboard("TUTOR");
  const stats = data?.stats;

  return (
    <DashboardShell
      role="tutor"
      title={tx("لوحة تحكم المدرس", "Tutor dashboard")}
      subtitle={
        stats
          ? stats.todayLessons
            ? `${tx("لديك ", "You have ")}${stats.todayLessons}${tx(" من الدروس اليوم.", " lessons today.")}`
            : tx("لا توجد دروس مجدولة اليوم.", "No lessons scheduled today.")
          : tx("جدولك وطلابك وأرباحك في مكان واحد.", "Your schedule, students and earnings.")
      }
      user={data?.user}
    >
      {state === "loading" ? <StatSkeleton /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {stats ? (
        <>
          <TutorOverview data={data} />
          <details className="card mt-6">
            <summary className="font-bold cursor-pointer">
              {tx("تقويم الدروس الأسبوعي والشهري", "Weekly and monthly calendar")}
            </summary>
            <Schedule role="tutor" />
          </details>
          <div className="tutor-profile" id="profile">
            <Panel
              title={tx("اكتمال الملف", "Profile completeness")}
              hint={stats.profileStatus ? profileStatusLabels[stats.profileStatus] : undefined}
            >
              <div className="grid place-items-center py-3">
                <div
                  className="grid h-36 w-36 place-items-center rounded-full"
                  style={{
                    background: `conic-gradient(var(--teal) ${stats.profileCompleteness * 3.6}deg, var(--light) 0deg)`,
                  }}
                >
                  <div className="grid h-[108px] w-[108px] place-items-center rounded-full bg-white text-center">
                    <div>
                      <p className="text-3xl font-black">{stats.profileCompleteness}%</p>
                      <p className="text-xs text-ink/45">{tx("مكتمل", "Completed")}</p>
                    </div>
                  </div>
                </div>
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {stats.profileChecklist.map((item) => (
                  <li key={item.key} className="flex items-center gap-2">
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-black ${item.done ? "bg-teal text-white" : "bg-ink/10 text-ink/40"}`}
                    >
                      {item.done ? "✓" : ""}
                    </span>
                    <span className={item.done ? "text-ink/70" : "font-bold"}>
                      {checklistLabels[item.key] ?? item.key}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={tx("تقييم الملف", "Tutor rating")}>
              <strong className="text-3xl">{stats.averageRating?.toFixed(1) ?? tx("جديد", "New")}</strong>
              <p>
                {stats.reviewCount} {tx("مراجعة", "reviews")}
              </p>
            </Panel>
          </div>
        </>
      ) : null}
    </DashboardShell>
  );
}

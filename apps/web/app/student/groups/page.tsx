"use client";
import { useText } from "../../../components/ui";

import { DashboardTab } from "../../../components/dashboard-tab";
import { Panel } from "../../../components/dashboard-shell";
import { OpenGroupCourses } from "../../../components/group-courses";

export default function StudentGroupsPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="student"
      title={tx("الكورسات الجماعية", "Group courses")}
      subtitle={tx(
        "اشترك في مجموعة صغيرة. الكورس يبدأ أول ما العدد يكتمل، ولو اتلغى المبلغ يرجع لك كامل.",
        "Join a small group. Classes start when full. Cancelled courses are fully refunded.",
      )}
    >
      <Panel title={tx("كورسات مفتوحة للاشتراك", "Open courses")}>
        <OpenGroupCourses mode="student" />
      </Panel>
    </DashboardTab>
  );
}

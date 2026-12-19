"use client";

import { DashboardTab } from "../../../components/dashboard-tab";
import { Panel } from "../../../components/dashboard-shell";
import { OpenGroupCourses } from "../../../components/group-courses";

export default function StudentGroupsPage() {
  return (
    <DashboardTab role="student" title="الكورسات الجماعية" subtitle="اشترك في مجموعة صغيرة. الكورس يبدأ أول ما العدد يكتمل، ولو اتلغى المبلغ يرجع لك كامل.">
      <Panel title="كورسات مفتوحة للاشتراك">
        <OpenGroupCourses mode="student" />
      </Panel>
    </DashboardTab>
  );
}

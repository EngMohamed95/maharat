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
        "اشترك مجانًا. يبدأ الكورس عند اكتمال العدد أو لما يبدأه المعلم.",
        "Join for free. The course starts when full or when the tutor starts it.",
      )}
    >
      <Panel title={tx("كورسات مفتوحة للاشتراك", "Open courses")}>
        <OpenGroupCourses mode="student" />
      </Panel>
    </DashboardTab>
  );
}

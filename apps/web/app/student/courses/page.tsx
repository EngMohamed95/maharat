"use client";
import { useText } from "../../../components/ui";

import { Courses } from "../../../components/courses";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function StudentCoursesPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="student"
      title={tx("كورساتي", "My courses")}
      subtitle={tx("الكورسات المشترك فيها ومواعيد دروس كل كورس.", "Your enrolled courses and lesson times.")}
    >
      <Courses teaching={false} />
    </DashboardTab>
  );
}

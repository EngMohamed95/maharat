"use client";

import { Courses } from "../../../components/courses";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function StudentCoursesPage() {
  return (
    <DashboardTab role="student" title="كورساتي" subtitle="الكورسات المشترك فيها ومواعيد دروس كل كورس.">
      <Courses teaching={false} />
    </DashboardTab>
  );
}

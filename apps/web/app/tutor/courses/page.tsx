"use client";

import { Courses } from "../../../components/courses";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function TutorCoursesPage() {
  return (
    <DashboardTab role="tutor" title="كورساتي وطلابي" subtitle="كورساتك والطلاب المشتركون في كل كورس ومواعيد دروسهم.">
      <Courses teaching />
    </DashboardTab>
  );
}

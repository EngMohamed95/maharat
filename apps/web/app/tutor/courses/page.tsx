"use client";
import { useText } from "../../../components/ui";

import { Courses } from "../../../components/courses";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function TutorCoursesPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="tutor"
      title={tx("كورساتي وطلابي", "Courses & students")}
      subtitle={tx(
        "كورساتك والطلاب المشتركون في كل كورس ومواعيد دروسهم.",
        "Your courses, enrolled students and lesson times.",
      )}
    >
      <Courses teaching />
    </DashboardTab>
  );
}

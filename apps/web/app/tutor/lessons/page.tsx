"use client";
import { useText } from "../../../components/ui";

import { BookingFeed } from "../../../components/booking-feed";
import { Panel } from "../../../components/dashboard-shell";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function TutorLessonsPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="tutor"
      title={tx("دروسي ومواعيدي", "My lessons")}
      subtitle={tx("الدروس القادمة والسابقة مع طلابك.", "Upcoming and past lessons with your students.")}
    >
      <Panel title={tx("دروسي", "My lessons")}>
        <BookingFeed role="tutor" />
      </Panel>
    </DashboardTab>
  );
}

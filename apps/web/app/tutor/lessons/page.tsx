"use client";

import { BookingFeed } from "../../../components/booking-feed";
import { Panel } from "../../../components/dashboard-shell";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function TutorLessonsPage() {
  return (
    <DashboardTab role="tutor" title="دروسي ومواعيدي" subtitle="الدروس القادمة والسابقة مع طلابك.">
      <Panel title="دروسي">
        <BookingFeed role="tutor" />
      </Panel>
    </DashboardTab>
  );
}

"use client";

import { BookingFeed } from "../../../components/booking-feed";
import { Panel } from "../../../components/dashboard-shell";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function StudentLessonsPage() {
  return (
    <DashboardTab role="student" title="حجوزاتي ومواعيدي" subtitle="دروسك القادمة والسابقة والملغاة.">
      <Panel title="حجوزاتي">
        <BookingFeed role="student" />
      </Panel>
    </DashboardTab>
  );
}

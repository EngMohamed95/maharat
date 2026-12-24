"use client";
import { useText } from "../../../components/ui";

import { BookingFeed } from "../../../components/booking-feed";
import { Panel } from "../../../components/dashboard-shell";
import { DashboardTab } from "../../../components/dashboard-tab";

export default function StudentLessonsPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="student"
      title={tx("حجوزاتي ومواعيدي", "My bookings")}
      subtitle={tx("دروسك القادمة والسابقة والملغاة.", "Your upcoming, past and cancelled lessons.")}
    >
      <Panel title={tx("حجوزاتي", "My bookings")}>
        <BookingFeed role="student" />
      </Panel>
    </DashboardTab>
  );
}

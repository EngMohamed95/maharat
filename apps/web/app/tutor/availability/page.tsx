"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { TutorSettings } from "../../../components/tutor-settings";
import { useText } from "../../../components/ui";

export default function TutorAvailabilityPage() {
  const tx = useText();
  return (
    <DashboardTab
      role="tutor"
      title={tx("مواعيد العمل", "Availability")}
      subtitle={tx(
        "حدّد ساعات عملك وإجازاتك. التغييرات بتنطبق على الحجوزات الجديدة فقط.",
        "Set your weekly hours and days off. Changes apply to new bookings only.",
      )}
    >
      <TutorSettings />
    </DashboardTab>
  );
}

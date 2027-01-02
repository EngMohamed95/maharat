"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Students } from "../../../components/students";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="tutor" title={tx("طلابي وملفاتي", "Students and files")} subtitle={tx("سجل كل طالب ومكتبة ملفاتك.", "Student records and your file library.")}>
      <Students />
    </DashboardTab>
  );
}

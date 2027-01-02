"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Learning } from "../../../components/learning";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="student" title={tx("الواجبات والملفات", "Assignments and files")} subtitle={tx("ما أرسله لك معلّموك.", "What your tutors sent you.")}>
      <Learning />
    </DashboardTab>
  );
}

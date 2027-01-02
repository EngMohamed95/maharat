"use client";
import { use } from "react";
import { DashboardTab } from "../../../../components/dashboard-tab";
import { StudentRecordView } from "../../../../components/students";
import { useText } from "../../../../components/ui";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const tx = useText();
  const { id } = use(params);
  return (
    <DashboardTab role="tutor" title={tx("سجل الطالب", "Student record")} subtitle={tx("الدروس والملاحظات والواجبات والملفات.", "Lessons, notes, assignments and files.")}>
      <StudentRecordView id={id} />
    </DashboardTab>
  );
}

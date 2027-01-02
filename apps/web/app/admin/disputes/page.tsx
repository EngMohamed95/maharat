"use client";
import { AdminPage } from "../../../components/admin-page";
import { AdminDisputes } from "../../../components/admin-platform";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <AdminPage title={tx("النزاعات والاسترداد", "Disputes and refunds")} subtitle={tx("قرارات الاسترداد بناءً على سجل الحضور.", "Refund decisions based on attendance.")}>
      {() => <AdminDisputes />}
    </AdminPage>
  );
}

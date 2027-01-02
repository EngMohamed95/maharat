"use client";
import { AdminPage } from "../../../components/admin-page";
import { AdminSettings } from "../../../components/admin-platform";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <AdminPage title={tx("الباقات والمحتوى", "Plans and settings")} subtitle={tx("قواعد الدفع والاشتراكات والأكواد والتخصصات.", "Payment rules, plans, codes and subjects.")}>
      {() => <AdminSettings />}
    </AdminPage>
  );
}

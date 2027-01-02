"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Verification } from "../../../components/verification";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="tutor" title={tx("الملف والتوثيق", "Profile and verification")} subtitle={tx("سيرتك الذاتية ومستنداتك وحالة التحقق.", "Your bio, documents and verification status.")}>
      <Verification />
    </DashboardTab>
  );
}

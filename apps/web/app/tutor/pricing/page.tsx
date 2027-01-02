"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Pricing } from "../../../components/pricing";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="tutor" title={tx("الأسعار والباقات", "Pricing and packages")} subtitle={tx("سعر الدرس وباقات الخصم والدرس التجريبي وتخصصاتك.", "Lesson price, discount packages, trial lesson and subjects.")}>
      <Pricing />
    </DashboardTab>
  );
}

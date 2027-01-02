"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Invoices } from "../../../components/invoices";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="student" title={tx("الفواتير والباقات", "Invoices and packages")} subtitle={tx("مدفوعاتك ورصيد باقاتك.", "Your payments and package balance.")}>
      <Invoices />
    </DashboardTab>
  );
}

"use client";
import { DashboardTab } from "../../../components/dashboard-tab";
import { Wallet } from "../../../components/wallet";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <DashboardTab role="tutor" title={tx("المحفظة والاشتراك", "Wallet and subscription")} subtitle={tx("أرباحك وتحويلاتك وحسابك البنكي واشتراكك.", "Earnings, payouts, bank account and subscription.")}>
      <Wallet />
    </DashboardTab>
  );
}

"use client";
import { AdminPage } from "../../../components/admin-page";
import { AdminFinance } from "../../../components/admin-platform";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <AdminPage title={tx("المالية والتسويات", "Finance and payouts")} subtitle={tx("مبالغ الضمان وتحويلات المعلّمين.", "Escrow and tutor payouts.")}>
      {() => <AdminFinance />}
    </AdminPage>
  );
}

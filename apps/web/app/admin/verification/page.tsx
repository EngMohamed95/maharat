"use client";
import { AdminPage } from "../../../components/admin-page";
import { AdminVerification } from "../../../components/admin-platform";
import { useText } from "../../../components/ui";

export default function Page() {
  const tx = useText();
  return (
    <AdminPage title={tx("التوثيق والجودة", "Verification and quality")} subtitle={tx("راجع الهويات والشهادات والفيديوهات التعريفية.", "Review identities, certificates and intro videos.")}>
      {() => <AdminVerification />}
    </AdminPage>
  );
}

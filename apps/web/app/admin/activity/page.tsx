"use client";
import { useText } from "../../../components/ui";
import { localText } from "../../../lib/locale";

import { useState } from "react";
import { AdminPage, FilterTabs } from "../../../components/admin-page";
import { ActivityFeed } from "../../../components/admin-panels";
import { Panel } from "../../../components/dashboard-shell";

const filters = [
  ["", localText("الكل", "All")],
  ["auth.", localText("تسجيل الدخول", "Log in")],
  ["booking.", localText("الحجوزات", "Bookings")],
  ["tutor_application.", localText("طلبات المعلّمين", "Tutor applications")],
  ["user.", localText("الحسابات", "Accounts")],
] as const;

export default function AdminActivityPage() {
  const tx = useText();
  const [action, setAction] = useState<(typeof filters)[number][0]>("");
  return (
    <AdminPage
      title={tx("سجل النشاط", "Activity log")}
      subtitle={tx(
        "سجل تدقيق غير قابل للتعديل لكل إجراء حساس على المنصة.",
        "Read-only audit log of sensitive actions.",
      )}
    >
      {() => (
        <Panel title={tx("الأحداث", "Events")}>
          <div className="mb-5">
            <FilterTabs value={action} options={filters} onChange={setAction} />
          </div>
          <ActivityFeed paginated pageSize={20} action={action} />
        </Panel>
      )}
    </AdminPage>
  );
}

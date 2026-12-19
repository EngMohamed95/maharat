"use client";

import { useState } from "react";
import { AdminPage, FilterTabs } from "../../../components/admin-page";
import { ActivityFeed } from "../../../components/admin-panels";
import { Panel } from "../../../components/dashboard-shell";

const filters = [["", "الكل"], ["auth.", "تسجيل الدخول"], ["booking.", "الحجوزات"], ["tutor_application.", "طلبات المعلّمين"], ["user.", "الحسابات"]] as const;

export default function AdminActivityPage() {
  const [action, setAction] = useState<(typeof filters)[number][0]>("");
  return (
    <AdminPage title="سجل النشاط" subtitle="سجل تدقيق غير قابل للتعديل لكل إجراء حساس على المنصة.">
      {() => (
        <Panel title="الأحداث">
          <div className="mb-5"><FilterTabs value={action} options={filters} onChange={setAction} /></div>
          <ActivityFeed paginated pageSize={20} action={action} />
        </Panel>
      )}
    </AdminPage>
  );
}

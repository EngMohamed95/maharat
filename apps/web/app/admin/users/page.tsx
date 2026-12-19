"use client";

import { AdminPage } from "../../../components/admin-page";
import { AdminUsers } from "../../../components/admin-users";
import { Panel } from "../../../components/dashboard-shell";

export default function AdminUsersPage() {
  return (
    <AdminPage title="المستخدمون" subtitle="ابحث عن مستخدم، وغيّر كلمة مروره أو عدّل حالة حسابه.">
      {(summary, reload) => (
        <Panel title="كل الحسابات" hint={`${summary.stats.totalUsers} حسابًا نشطًا`}>
          <AdminUsers currentUserId={summary.user.id} onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

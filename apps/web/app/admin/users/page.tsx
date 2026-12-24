"use client";
import { useText } from "../../../components/ui";

import { AdminPage } from "../../../components/admin-page";
import { AdminUsers } from "../../../components/admin-users";
import { Panel } from "../../../components/dashboard-shell";

export default function AdminUsersPage() {
  const tx = useText();
  return (
    <AdminPage
      title={tx("المستخدمون", "Users")}
      subtitle={tx(
        "ابحث عن مستخدم، وغيّر كلمة مروره أو عدّل حالة حسابه.",
        "Find users, change passwords or manage account status.",
      )}
    >
      {(summary, reload) => (
        <Panel
          title={tx("كل الحسابات", "All accounts")}
          hint={`${summary.stats.totalUsers}${tx(" حسابًا نشطًا", " active accounts")}`}
        >
          <AdminUsers currentUserId={summary.user.id} onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

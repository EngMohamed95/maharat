"use client";

import { useState } from "react";
import { AdminPage, FilterTabs } from "../../../components/admin-page";
import { TutorApplications, type ApplicationStatus } from "../../../components/admin-panels";
import { Panel } from "../../../components/dashboard-shell";

const tabs = [["SUBMITTED", "بانتظار المراجعة"], ["APPROVED", "معتمدة"], ["REJECTED", "مرفوضة"]] as const;

export default function AdminApplicationsPage() {
  const [status, setStatus] = useState<ApplicationStatus>("SUBMITTED");
  return (
    <AdminPage title="طلبات انضمام المعلّمين" subtitle="راجع ملفات المتقدمين واعتمدها أو ارفضها. الاعتماد يمنح دور المعلّم ويُظهر الملف للطلاب.">
      {(summary, reload) => (
        <Panel title="الطلبات" hint={`${summary.stats.pendingApplications} بانتظار المراجعة`}>
          <div className="mb-5"><FilterTabs value={status} options={tabs} onChange={setStatus} /></div>
          <TutorApplications status={status} onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

"use client";
import { useText } from "../../../components/ui";
import { localText } from "../../../lib/locale";

import { useState } from "react";
import { AdminPage, FilterTabs } from "../../../components/admin-page";
import { TutorApplications, type ApplicationStatus } from "../../../components/admin-panels";
import { Panel } from "../../../components/dashboard-shell";

const tabs = [
  ["SUBMITTED", localText("بانتظار المراجعة", "Awaiting review")],
  ["APPROVED", localText("معتمدة", "Approved")],
  ["REJECTED", localText("مرفوضة", "Declined")],
] as const;

export default function AdminApplicationsPage() {
  const tx = useText();
  const [status, setStatus] = useState<ApplicationStatus>("SUBMITTED");
  return (
    <AdminPage
      title={tx("طلبات انضمام المعلّمين", "Tutor applications")}
      subtitle={tx(
        "راجع ملفات المتقدمين واعتمدها أو ارفضها. الاعتماد يمنح دور المعلّم ويُظهر الملف للطلاب.",
        "Review applicants. Approval grants tutor access and publishes the profile.",
      )}
    >
      {(summary, reload) => (
        <Panel
          title={tx("الطلبات", "Applications")}
          hint={`${summary.stats.pendingApplications}${tx(" بانتظار المراجعة", " Awaiting review")}`}
        >
          <div className="mb-5">
            <FilterTabs value={status} options={tabs} onChange={setStatus} />
          </div>
          <TutorApplications status={status} onChange={reload} />
        </Panel>
      )}
    </AdminPage>
  );
}

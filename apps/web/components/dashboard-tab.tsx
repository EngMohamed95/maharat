"use client";

import type { ReactNode } from "react";
import { dashboardRole, useAccount } from "./account";
import { AccessNotice, DashboardShell, type DashboardRole } from "./dashboard-shell";

const requiredRole: Record<DashboardRole, string> = { student: "STUDENT", tutor: "TUTOR", admin: "ADMIN" };

/** One dashboard tab (its own page in the sidebar). Shows the tab only to accounts that have its role. */
export function DashboardTab({
  role,
  title,
  subtitle,
  children,
}: {
  role: DashboardRole;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { account } = useAccount();
  const allowed = account?.roles.includes(requiredRole[role]);
  return (
    <DashboardShell role={role} title={title} subtitle={subtitle} user={account}>
      {account && !allowed ? (
        <AccessNotice state="wrong-role" actualRole={requiredRole[dashboardRole(account)]} />
      ) : allowed ? (
        children
      ) : null}
    </DashboardShell>
  );
}

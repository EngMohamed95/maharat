"use client";
import { useText } from "./ui";

import type { ReactNode } from "react";
import { AccessNotice, DashboardShell } from "./dashboard-shell";
import { useDashboard, type AdminSummary } from "./use-dashboard";

/** Shell for admin sub-pages: verifies the session is an admin before rendering any admin data. */
export function AdminPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: (summary: AdminSummary, reload: () => void) => ReactNode;
}) {
  const { state, data, actualRole, reload } = useDashboard("ADMIN");
  return (
    <DashboardShell role="admin" title={title} subtitle={subtitle} user={data?.user}>
      {state === "loading" ? <div className="h-40 animate-pulse rounded-3xl bg-white" /> : null}
      {state !== "loading" && state !== "ready" ? <AccessNotice state={state} actualRole={actualRole} /> : null}
      {data ? children(data, reload) : null}
    </DashboardShell>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const tx = useText();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize)
    return (
      <p className="mt-4 text-xs text-ink/40">
        {total}
        {tx(" نتيجة", " results")}
      </p>
    );
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-xs text-ink/45">
        {tx("صفحة ", "Page ")}
        {page}
        {tx(" من ", " of ")}
        {pages} · {total}
        {tx(" نتيجة", " results")}
      </p>
      <div className="flex gap-2">
        <button
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          className="rounded-full border border-ink/10 px-4 py-1.5 font-bold disabled:opacity-40"
        >
          {tx("السابق", "Previous")}
        </button>
        <button
          onClick={() => onPage(page + 1)}
          disabled={page >= pages}
          className="rounded-full border border-ink/10 px-4 py-1.5 font-bold disabled:opacity-40"
        >
          {tx("التالي", "Next")}
        </button>
      </div>
    </div>
  );
}

export function FilterTabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap rounded-full bg-[#f6f7f9] p-1 text-sm font-bold" role="group">
      {options.map(([key, label]) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`rounded-full px-4 py-1.5 ${value === key ? "bg-white shadow-sm" : "text-ink/50"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

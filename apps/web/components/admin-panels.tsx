"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, apiGet, apiMutate, formatDateTime, formatMoney, formatRelative, stateFromError, type LoadState } from "../lib/api";
import { Pager, type Paged } from "./admin-page";

type Application = {
  id: string;
  status: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  documentCount: number;
  applicant: {
    displayName: string;
    email: string;
    tutorProfile: {
      headline: string;
      hourlyRateMinor: number;
      currency: string;
      languages: { language: { code: string; nameAr: string } }[];
    } | null;
  };
};

export type ApplicationStatus = "SUBMITTED" | "APPROVED" | "REJECTED";

export function TutorApplications({ onChange, status = "SUBMITTED" }: { onChange?: () => void; status?: ApplicationStatus }) {
  const [rows, setRows] = useState<Application[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    setState("loading");
    apiGet<Application[]>(`/admin/tutor-applications?status=${status}`)
      .then((data) => {
        setRows(data);
        setState("ready");
      })
      .catch((error) => setState(stateFromError(error)));
  }, [status]);

  useEffect(load, [load]);

  async function decide(application: Application, decision: "approve" | "reject") {
    let notes: string | undefined;
    if (decision === "reject") {
      const reason = window.prompt(`سبب رفض طلب ${application.applicant.displayName} (اختياري):`);
      if (reason === null) return;
      notes = reason.trim() || undefined;
    }
    setBusyId(application.id);
    setNotice(null);
    try {
      await apiMutate(`/admin/tutor-applications/${application.id}/${decision}`, "PATCH", notes ? { notes } : {});
      setNotice({ ok: true, text: decision === "approve" ? `تم اعتماد ${application.applicant.displayName} وأصبح ملفه ظاهرًا للطلاب.` : `تم رفض طلب ${application.applicant.displayName}.` });
      onChange?.();
    } catch (error) {
      setNotice({ ok: false, text: error instanceof ApiError && error.status === 409 ? "تمت مراجعة هذا الطلب بالفعل." : "تعذر حفظ القرار. حاول مرة أخرى." });
    } finally {
      setBusyId(null);
      load();
    }
  }

  if (state === "loading") return <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">جارٍ تحميل الطلبات…</div>;
  if (state !== "ready") return <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">تعذر تحميل طلبات المعلّمين.</div>;

  return (
    <div>
      {notice ? <p className={`mb-4 rounded-xl p-3 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{notice.text}</p> : null}
      {!rows.length ? (
        <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">{status === "SUBMITTED" ? "لا توجد طلبات بانتظار المراجعة." : "لا توجد طلبات في هذه الحالة."}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-right text-sm">
            <thead>
              <tr className="border-b border-ink/10 text-xs text-ink/40">
                <th className="pb-3 font-bold">المتقدم</th>
                <th className="pb-3 font-bold">اللغة والسعر</th>
                <th className="pb-3 font-bold">وقت التقديم</th>
                <th className="pb-3 font-bold">{status === "SUBMITTED" ? "القرار" : "المراجعة"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((application) => {
                const profile = application.applicant.tutorProfile;
                return (
                  <tr key={application.id} className="border-b border-ink/5 align-top last:border-0">
                    <td className="py-4">
                      <p className="font-black">{application.applicant.displayName}</p>
                      <p className="mt-1 max-w-xs text-xs leading-5 text-ink/50">{profile?.headline ?? "لا يوجد ملف تعريفي"}</p>
                    </td>
                    <td className="py-4 text-ink/60">
                      {profile ? (
                        <>
                          <p>{profile.languages.map((entry) => entry.language.nameAr).join("، ") || "—"}</p>
                          <p className="mt-1 font-bold">{formatMoney(profile.hourlyRateMinor, profile.currency)} / ساعة</p>
                        </>
                      ) : "—"}
                    </td>
                    <td className="py-4 text-ink/55">{application.submittedAt ? formatRelative(application.submittedAt) : "—"}</td>
                    <td className="py-4">
                      {status !== "SUBMITTED" ? (
                        <div className="text-xs text-ink/55">
                          <span className={`rounded-full px-3 py-1 font-bold ${application.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{application.status === "APPROVED" ? "معتمد" : "مرفوض"}</span>
                          {application.reviewedAt ? <p className="mt-2">{formatDateTime(application.reviewedAt)}</p> : null}
                          {application.reviewNotes ? <p className="mt-1 max-w-[220px] leading-5">{application.reviewNotes}</p> : null}
                        </div>
                      ) : (
                      <div className="flex gap-2">
                        <button onClick={() => decide(application, "approve")} disabled={busyId === application.id || !profile} className="rounded-full bg-teal px-4 py-2 text-xs font-bold text-white disabled:opacity-50">اعتماد</button>
                        <button onClick={() => decide(application, "reject")} disabled={busyId === application.id} className="rounded-full border border-rose-200 px-4 py-2 text-xs font-bold text-rose-700 disabled:opacity-50">رفض</button>
                      </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type Activity = { id: string; action: string; resourceType: string; createdAt: string; ipAddress: string | null; actor: { displayName: string; email: string } | null };

export const actionLabels: Record<string, string> = {
  "auth.login": "سجّل الدخول",
  "booking.cancelled": "ألغى حجزًا",
  "booking.completed": "أكّد إتمام درس",
  "tutor_application.approved": "اعتمد طلب معلّم",
  "tutor_application.rejected": "رفض طلب معلّم",
  "user.password_changed": "غيّر كلمة مرور حسابه",
  "user.password_reset": "غيّر كلمة مرور مستخدم",
  "user.suspended": "أوقف حساب مستخدم",
  "user.reactivated": "أعاد تفعيل حساب مستخدم",
};

export function ActivityFeed({ refreshKey = 0, pageSize = 8, paginated = false, action = "" }: { refreshKey?: number; pageSize?: number; paginated?: boolean; action?: string }) {
  const [data, setData] = useState<Paged<Activity> | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [page, setPage] = useState(1);

  const [lastAction, setLastAction] = useState(action);
  if (lastAction !== action) {
    // Reset to the first page in the same render when the filter changes.
    setLastAction(action);
    setPage(1);
  }

  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize), ...(action ? { action } : {}) });
    apiGet<Paged<Activity>>(`/admin/activity?${query}`)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setState("ready");
      })
      .catch((error) => {
        if (!cancelled) setState(stateFromError(error));
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, page, pageSize, action]);

  if (state === "loading") return <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">جارٍ التحميل…</div>;
  if (state !== "ready" || !data) return <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">تعذر تحميل سجل النشاط.</div>;
  if (!data.items.length) return <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">لا يوجد نشاط مسجّل.</div>;

  return (
    <div>
      <ol className="space-y-3">
        {data.items.map((row) => (
          <li key={row.id} className="flex items-start justify-between gap-3 rounded-2xl bg-[#f6f7f9] p-4 text-sm">
            <div>
              <p><span className="font-black">{row.actor?.displayName ?? "النظام"}</span> {actionLabels[row.action] ?? row.action}</p>
              {paginated && row.actor ? <p className="mt-1 text-xs text-ink/40" dir="ltr">{row.actor.email}{row.ipAddress ? ` · ${row.ipAddress}` : ""}</p> : null}
            </div>
            <span className="shrink-0 text-xs text-ink/45" title={formatDateTime(row.createdAt)}>{formatRelative(row.createdAt)}</span>
          </li>
        ))}
      </ol>
      {paginated ? <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}

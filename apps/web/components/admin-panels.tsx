"use client";
import { useText, DataTable } from "./ui";
import { localText } from "../lib/locale";

import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  apiGet,
  apiMutate,
  formatDateTime,
  formatRelative,
  stateFromError,
  type LoadState,
} from "../lib/api";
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
      currency: string;
      languages: { language: { code: string; nameAr: string } }[];
    } | null;
  };
};

export type ApplicationStatus = "SUBMITTED" | "APPROVED" | "REJECTED";

export function TutorApplications({
  onChange,
  status = "SUBMITTED",
}: {
  onChange?: () => void;
  status?: ApplicationStatus;
}) {
  const tx = useText();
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
    if (
      !window.confirm(
        (decision === "approve"
          ? tx("اعتماد الطلب؟", "Approve application?")
          : tx("رفض الطلب؟", "Decline application?")) +
          " " +
          application.applicant.displayName,
      )
    )
      return;
    let notes: string | undefined;
    if (decision === "reject") {
      const reason = window.prompt(
        `${tx("سبب رفض طلب ", "Reason for declining the application from ")}${application.applicant.displayName}${tx(" (اختياري):", " (optional)")}`,
      );
      if (reason === null) return;
      notes = reason.trim() || undefined;
    }
    setBusyId(application.id);
    setNotice(null);
    try {
      await apiMutate(`/admin/tutor-applications/${application.id}/${decision}`, "PATCH", notes ? { notes } : {});
      setNotice({
        ok: true,
        text:
          decision === "approve"
            ? `${tx("تم اعتماد ", "Approved ")}${application.applicant.displayName}${tx(" وأصبح ملفه ظاهرًا للطلاب.", " and published their profile.")}`
            : `${tx("تم رفض طلب ", "Declined application from ")}${application.applicant.displayName}.`,
      });
      onChange?.();
    } catch (error) {
      setNotice({
        ok: false,
        text:
          error instanceof ApiError && error.status === 409
            ? tx("تمت مراجعة هذا الطلب بالفعل.", "Already reviewed.")
            : tx("تعذر حفظ القرار. حاول مرة أخرى.", "Could not save decision. Try again."),
      });
    } finally {
      setBusyId(null);
      load();
    }
  }

  if (state === "loading")
    return (
      <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">
        {tx("جارٍ تحميل الطلبات…", "Loading applications…")}
      </div>
    );
  if (state !== "ready")
    return (
      <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">
        {tx("تعذر تحميل طلبات المعلّمين.", "Unable to load applications.")}
      </div>
    );

  return (
    <div>
      {notice ? (
        <p
          className={`mb-4 rounded-xl p-3 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
        >
          {notice.text}
        </p>
      ) : null}
      {!rows.length ? (
        <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">
          {status === "SUBMITTED"
            ? tx("لا توجد طلبات بانتظار المراجعة.", "No applications awaiting review.")
            : tx("لا توجد طلبات في هذه الحالة.", "No applications with this status.")}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <DataTable>
            <thead>
              <tr className="border-b border-ink/10 text-xs text-ink/40">
                <th className="pb-3 font-bold">{tx("المتقدم", "Applicant")}</th>
                <th className="pb-3 font-bold">{tx("اللغة", "Language")}</th>
                <th className="pb-3 font-bold">{tx("وقت التقديم", "Submitted")}</th>
                <th className="pb-3 font-bold">
                  {status === "SUBMITTED" ? tx("القرار", "Decision") : tx("المراجعة", "Review")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((application) => {
                const profile = application.applicant.tutorProfile;
                return (
                  <tr key={application.id} className="border-b border-ink/5 align-top last:border-0">
                    <td data-label={tx("المتقدم", "Applicant")} className="py-4">
                      <p className="font-black">{application.applicant.displayName}</p>
                      <p className="mt-1 max-w-xs text-xs leading-5 text-ink/50">
                        {profile?.headline ?? tx("لا يوجد ملف تعريفي", "No profile")}
                      </p>
                    </td>
                    <td data-label={tx("اللغة", "Language")} className="py-4 text-ink/60">
                      {profile ? (
                        <>
                          <p>
                            {profile.languages
                              .map((entry) =>
                                tx(
                                  entry.language.nameAr,
                                  new Intl.DisplayNames(["en"], { type: "language" }).of(entry.language.code) ??
                                    entry.language.code,
                                ),
                              )
                              .join(tx("، ", ", ")) || "—"}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label={tx("وقت التقديم", "Submitted")} className="py-4 text-ink/55">
                      {application.submittedAt ? formatRelative(application.submittedAt) : "—"}
                    </td>
                    <td
                      data-label={status === "SUBMITTED" ? tx("القرار", "Decision") : tx("المراجعة", "Review")}
                      className="py-4"
                    >
                      {status !== "SUBMITTED" ? (
                        <div className="text-xs text-ink/55">
                          <span
                            className={`rounded-full px-3 py-1 font-bold ${application.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
                          >
                            {application.status === "APPROVED" ? tx("معتمد", "Approved") : tx("مرفوض", "Declined")}
                          </span>
                          {application.reviewedAt ? (
                            <p className="mt-2">{formatDateTime(application.reviewedAt)}</p>
                          ) : null}
                          {application.reviewNotes ? (
                            <p className="mt-1 max-w-[220px] leading-5">{application.reviewNotes}</p>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            onClick={() => decide(application, "approve")}
                            disabled={busyId === application.id || !profile}
                            className="rounded-full bg-teal px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {tx("اعتماد", "Approve")}
                          </button>
                          <button
                            onClick={() => decide(application, "reject")}
                            disabled={busyId === application.id}
                            className="rounded-full border border-rose-200 px-4 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                          >
                            {tx("رفض", "Decline")}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </div>
      )}
    </div>
  );
}

type Activity = {
  id: string;
  action: string;
  resourceType: string;
  createdAt: string;
  ipAddress: string | null;
  actor: { displayName: string; email: string } | null;
};

export const actionLabels: Record<string, string> = {
  "auth.login": localText("سجّل الدخول", "Signed in"),
  "booking.cancelled": localText("ألغى حجزًا", "Cancelled a booking"),
  "booking.completed": localText("أكّد إتمام درس", "Marked lesson complete"),
  "tutor_application.approved": localText("اعتمد طلب معلّم", "Approved a tutor"),
  "tutor_application.rejected": localText("رفض طلب معلّم", "Declined a tutor"),
  "user.password_changed": localText("غيّر كلمة مرور حسابه", "Changed their password"),
  "user.password_reset": localText("غيّر كلمة مرور مستخدم", "Changed a user password"),
  "user.suspended": localText("أوقف حساب مستخدم", "Suspended a user"),
  "user.reactivated": localText("أعاد تفعيل حساب مستخدم", "Reactivated a user"),
  "settings.updated": localText("عدّل قواعد المنصة", "Changed platform rules"),
  "plan.created": localText("أضاف باقة اشتراك", "Added a subscription plan"),
  "plan.updated": localText("عدّل باقة اشتراك", "Changed a subscription plan"),
  "coupon.created": localText("أضاف كود خصم", "Added a discount code"),
  "coupon.updated": localText("عدّل كود خصم", "Changed a discount code"),
  "subject.created": localText("أضاف تخصصًا", "Added a subject"),
  "subject.updated": localText("عدّل تخصصًا", "Changed a subject"),
  "document.verified": localText("اعتمد مستند معلّم", "Approved a tutor document"),
  "document.rejected": localText("رفض مستند معلّم", "Declined a tutor document"),
  "intro_video.verified": localText("اعتمد فيديو تعريفيًا", "Approved an intro video"),
  "intro_video.rejected": localText("رفض فيديو تعريفيًا", "Declined an intro video"),
  "payment.received": localText("دفع مبلغًا", "Made a payment"),
  "payout.requested": localText("طلب سحب رصيده", "Requested a payout"),
  "payout.batch_created": localText("جهّز تحويلات المعلّمين", "Prepared tutor payouts"),
  "payout.approve": localText("اعتمد تحويلًا", "Approved a payout"),
  "payout.paid": localText("سجّل إتمام تحويل", "Marked a payout as paid"),
  "payout.cancel": localText("ألغى تحويلًا", "Cancelled a payout"),
  "payout.account_changed": localText("غيّر حسابه البنكي", "Changed their bank account"),
  "payout.account_viewed": localText("اطّلع على حساب بنكي لمعلّم", "Viewed a tutor's bank account"),
  "dispute.opened": localText("فتح شكوى", "Opened a dispute"),
  "dispute.refunded": localText("حلّ شكوى باسترداد المبلغ", "Resolved a dispute with a refund"),
  "dispute.rejected": localText("رفض شكوى", "Declined a dispute"),
  "recording.consent_given": localText("وافق على تسجيل درس", "Agreed to a lesson recording"),
  "recording.consent_withdrawn": localText("سحب موافقته على التسجيل", "Withdrew recording consent"),
  "recording.deleted": localText("حذف تسجيل درس", "Deleted a recording"),
  "tutor.offer_updated": localText("عدّل أسعاره", "Changed their prices"),
  "tutor.schedule_updated": localText("عدّل مواعيد عمله", "Changed their schedule"),
  "lesson.joined": localText("دخل قاعة الدرس", "Joined a lesson room"),
  "course.group_created": localText("أنشأ كورسًا جماعيًا", "Created a group course"),
  "course.enrolled": localText("اشترك في كورس", "Enrolled in a course"),
  "course.withdrawn": localText("انسحب من كورس", "Left a course"),
  "course.started": localText("بدأ كورسًا", "Started a course"),
  "course.cancelled": localText("ألغى كورسًا", "Cancelled a course"),
  "course.message": localText("أرسل رسالة في كورس", "Sent a course message"),
  "user.deleted": localText("حذف حساب مستخدم", "Deleted a user account"),
  "user.terms_accepted": localText("وافق على الشروط", "Accepted the terms"),
};

export function ActivityFeed({
  refreshKey = 0,
  pageSize = 8,
  paginated = false,
  action = "",
}: {
  refreshKey?: number;
  pageSize?: number;
  paginated?: boolean;
  action?: string;
}) {
  const tx = useText();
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
    const query = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      ...(action ? { action } : {}),
    });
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

  if (state === "loading")
    return (
      <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">
        {tx("جارٍ التحميل…", "Loading…")}
      </div>
    );
  if (state !== "ready" || !data)
    return (
      <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">
        {tx("تعذر تحميل سجل النشاط.", "Unable to load activity.")}
      </div>
    );
  if (!data.items.length)
    return (
      <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">
        {tx("لا يوجد نشاط مسجّل.", "No activity yet.")}
      </div>
    );

  return (
    <div>
      <ol className="space-y-3">
        {data.items.map((row) => (
          <li key={row.id} className="flex items-start justify-between gap-3 rounded-2xl bg-[#f6f7f9] p-4 text-sm">
            <div>
              <p>
                <span className="font-black">{row.actor?.displayName ?? tx("النظام", "System")}</span>{" "}
                {actionLabels[row.action] ?? row.action}
              </p>
              {paginated && row.actor ? (
                <p className="mt-1 text-xs text-ink/40" dir="ltr">
                  {row.actor.email}
                  {row.ipAddress ? ` · ${row.ipAddress}` : ""}
                </p>
              ) : null}
            </div>
            <span className="shrink-0 text-xs text-ink/45" title={formatDateTime(row.createdAt)}>
              {formatRelative(row.createdAt)}
            </span>
          </li>
        ))}
      </ol>
      {paginated ? <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}

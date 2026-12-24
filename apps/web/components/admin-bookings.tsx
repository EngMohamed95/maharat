"use client";
import { useText, DataTable, RowActions } from "./ui";
import { localText } from "../lib/locale";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  apiGet,
  apiMutate,
  formatDateTime,
  formatMoney,
  stateFromError,
  type LoadState,
} from "../lib/api";
import { FilterTabs, Pager, type Paged } from "./admin-page";

type AdminBooking = {
  id: string;
  status: string;
  type: string;
  startsAt: string;
  endsAt: string;
  priceMinor: number;
  platformFeeMinor: number;
  currency: string;
  cancellationReason: string | null;
  student: { displayName: string; email: string };
  tutor: { displayName: string; email: string };
  payments: { status: string }[];
};

const statusFilters = [
  ["", localText("الكل", "All")],
  ["CONFIRMED", localText("مؤكدة", "Confirmed")],
  ["COMPLETED", localText("مكتملة", "Completed")],
  ["CANCELLED", localText("ملغاة", "Cancelled")],
  ["PENDING_PAYMENT", localText("بانتظار الدفع", "Awaiting payment")],
  ["EXPIRED", localText("منتهية", "Expired")],
] as const;
const statusStyles: Record<string, [string, string]> = {
  CONFIRMED: [localText("مؤكد", "Confirmed"), "bg-emerald-50 text-emerald-700"],
  PENDING_PAYMENT: [localText("بانتظار الدفع", "Awaiting payment"), "bg-amber-50 text-amber-700"],
  COMPLETED: [localText("مكتمل", "Completed"), "bg-sky-50 text-sky-700"],
  CANCELLED: [localText("ملغي", "Cancelled"), "bg-rose-50 text-rose-700"],
  EXPIRED: [localText("منتهي", "Expired"), "bg-ink/5 text-ink/50"],
};
const cancellationLabels: Record<string, string> = {
  "Cancelled by student": localText("ألغاه الطالب", "Cancelled by student"),
  "Cancelled by tutor": localText("ألغاه المعلّم", "Cancelled by tutor"),
  "Cancelled by admin": localText("ألغته الإدارة", "Cancelled by admin"),
};
const paymentLabels: Record<string, string> = {
  CAPTURED: localText("مدفوع", "Paid"),
  REFUNDED: localText("مسترد", "Refunded"),
  PENDING: localText("معلّق", "Pending"),
  FAILED: localText("فشل", "Failed"),
};

export function AdminBookings({ onChange }: { onChange?: () => void }) {
  const tx = useText();
  const [status, setStatus] = useState<(typeof statusFilters)[number][0]>("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminBooking> | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const requestId = useRef(0);
  const load = useCallback(() => {
    const id = ++requestId.current;
    const query = new URLSearchParams({
      page: String(page),
      pageSize: "15",
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
    });
    apiGet<Paged<AdminBooking>>(`/admin/bookings?${query}`)
      .then((result) => {
        if (id !== requestId.current) return; // a newer request superseded this one
        setData(result);
        setState("ready");
      })
      .catch((error) => {
        if (id === requestId.current) setState(stateFromError(error));
      });
  }, [page, status, search]);

  useEffect(load, [load]);

  async function act(booking: AdminBooking, action: "cancel" | "complete") {
    if (action === "complete" && !window.confirm(tx("تأكيد إتمام الدرس؟", "Mark lesson complete?"))) return;
    if (
      action === "cancel" &&
      !window.confirm(
        `${tx("إلغاء درس ", "Cancel lesson for ")}${booking.student.displayName}${tx(" مع ", " with ")}${booking.tutor.displayName}${tx("؟ سيُسترد المبلغ التجريبي بالكامل.", "? The full test payment will be refunded.")}`,
      )
    )
      return;
    setBusyId(booking.id);
    setNotice(null);
    try {
      await apiMutate(`/bookings/${booking.id}/${action}`, "PATCH");
      setNotice({
        ok: true,
        text:
          action === "cancel"
            ? tx("تم إلغاء الحجز واسترداد المبلغ.", "Booking cancelled and payment refunded.")
            : tx("تم تأكيد إتمام الدرس.", "Lesson marked complete."),
      });
      onChange?.();
    } catch (error) {
      setNotice({
        ok: false,
        text:
          error instanceof ApiError && error.status === 409
            ? tx("تغيّرت حالة الحجز بالفعل. تم تحديث القائمة.", "Booking changed. List refreshed.")
            : tx("تعذر تنفيذ العملية.", "Action failed."),
      });
    } finally {
      setBusyId(null);
      load();
    }
  }

  const now = Date.now();
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          aria-label={tx("بحث", "Search")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder={tx("ابحث باسم أو بريد الطالب أو المعلّم", "Search by student or tutor name or email")}
          className="min-w-[240px] flex-1 rounded-full bg-[#f6f7f9] px-5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-teal/30"
        />
        <FilterTabs
          value={status}
          options={statusFilters}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      {notice ? (
        <p
          className={`mb-4 rounded-xl p-3 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
        >
          {notice.text}
        </p>
      ) : null}
      {state === "loading" ? (
        <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">
          {tx("جارٍ تحميل الحجوزات…", "Loading bookings…")}
        </div>
      ) : null}
      {state !== "loading" && state !== "ready" ? (
        <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">
          {tx("تعذر تحميل الحجوزات.", "Unable to load bookings.")}
        </div>
      ) : null}
      {state === "ready" && data ? (
        data.items.length ? (
          <>
            <div className="overflow-x-auto">
              <DataTable>
                <thead>
                  <tr className="border-b border-ink/10 text-xs text-ink/40">
                    <th className="pb-3 font-bold">{tx("الطالب", "Student")}</th>
                    <th className="pb-3 font-bold">{tx("المعلّم", "Tutor")}</th>
                    <th className="pb-3 font-bold">{tx("الموعد", "Date and time")}</th>
                    <th className="pb-3 font-bold">{tx("المبلغ / العمولة", "Amount / fee")}</th>
                    <th className="pb-3 font-bold">{tx("الحالة", "Status")}</th>
                    <th className="pb-3 font-bold">{tx("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((booking) => {
                    const [label, className] = statusStyles[booking.status] ?? [
                      booking.status,
                      "bg-ink/5 text-ink/50",
                    ];
                    const minutes = Math.round(
                      (new Date(booking.endsAt).getTime() - new Date(booking.startsAt).getTime()) / 60_000,
                    );
                    const active = booking.status === "CONFIRMED" || booking.status === "PENDING_PAYMENT";
                    const canComplete =
                      booking.status === "CONFIRMED" && new Date(booking.endsAt).getTime() <= now;
                    const payment = booking.payments[0]?.status;
                    return (
                      <tr key={booking.id} className="border-b border-ink/5 align-top last:border-0">
                        <td data-label={tx("الطالب", "Student")} className="py-3">
                          <p className="font-bold">{booking.student.displayName}</p>
                          <p className="text-xs text-ink/40" dir="ltr">
                            {booking.student.email}
                          </p>
                        </td>
                        <td data-label={tx("المعلّم", "Tutor")} className="py-3">
                          <p className="font-bold">{booking.tutor.displayName}</p>
                          <p className="text-xs text-ink/40" dir="ltr">
                            {booking.tutor.email}
                          </p>
                        </td>
                        <td data-label={tx("الموعد", "Date and time")} className="py-3 text-ink/60">
                          {formatDateTime(booking.startsAt)}
                          <p className="text-xs text-ink/40">
                            {minutes}
                            {tx(" دقيقة · ", " min · ")}
                            {booking.type === "TRIAL" ? tx("تجريبي", "Trial") : tx("عادي", "Regular")}
                          </p>
                        </td>
                        <td data-label={tx("المبلغ / العمولة", "Amount / fee")} className="py-3">
                          <p className="font-bold">{formatMoney(booking.priceMinor, booking.currency)}</p>
                          <p className="text-xs text-ink/40">
                            {formatMoney(booking.platformFeeMinor, booking.currency)}
                            {payment ? ` · ${paymentLabels[payment] ?? payment}` : ""}
                          </p>
                        </td>
                        <td data-label={tx("الحالة", "Status")} className="py-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}>
                            {label}
                          </span>
                          {booking.cancellationReason ? (
                            <p className="mt-1 text-xs text-ink/40">
                              {cancellationLabels[booking.cancellationReason] ?? booking.cancellationReason}
                            </p>
                          ) : null}
                        </td>
                        <td data-label={tx("إجراء", "Action")} className="py-3">
                          {active || canComplete ? (
                            <RowActions>
                              {canComplete ? (
                                <button
                                  onClick={() => act(booking, "complete")}
                                  disabled={busyId === booking.id}
                                  className="rounded-full bg-teal px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                                >
                                  {tx("إتمام", "Complete")}
                                </button>
                              ) : null}
                              {active ? (
                                <button
                                  onClick={() => act(booking, "cancel")}
                                  disabled={busyId === booking.id}
                                  className="rounded-full border border-rose-200 px-3 py-1 text-xs font-bold text-rose-700 disabled:opacity-50"
                                >
                                  {tx("إلغاء", "Cancel")}
                                </button>
                              ) : null}
                            </RowActions>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : (
          <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">
            {tx("لا توجد حجوزات مطابقة.", "No matching bookings.")}
          </div>
        )
      ) : null}
    </div>
  );
}

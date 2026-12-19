"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiGet, apiMutate, formatDateTime, formatMoney, stateFromError, type LoadState } from "../lib/api";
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

const statusFilters = [["", "الكل"], ["CONFIRMED", "مؤكدة"], ["COMPLETED", "مكتملة"], ["CANCELLED", "ملغاة"], ["PENDING_PAYMENT", "بانتظار الدفع"], ["EXPIRED", "منتهية"]] as const;
const statusStyles: Record<string, [string, string]> = {
  CONFIRMED: ["مؤكد", "bg-emerald-50 text-emerald-700"],
  PENDING_PAYMENT: ["بانتظار الدفع", "bg-amber-50 text-amber-700"],
  COMPLETED: ["مكتمل", "bg-sky-50 text-sky-700"],
  CANCELLED: ["ملغي", "bg-rose-50 text-rose-700"],
  EXPIRED: ["منتهي", "bg-ink/5 text-ink/50"],
};
const cancellationLabels: Record<string, string> = { "Cancelled by student": "ألغاه الطالب", "Cancelled by tutor": "ألغاه المعلّم", "Cancelled by admin": "ألغته الإدارة" };
const paymentLabels: Record<string, string> = { CAPTURED: "مدفوع", REFUNDED: "مسترد", PENDING: "معلّق", FAILED: "فشل" };

export function AdminBookings({ onChange }: { onChange?: () => void }) {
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
    const query = new URLSearchParams({ page: String(page), pageSize: "15", ...(status ? { status } : {}), ...(search ? { search } : {}) });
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
    if (action === "cancel" && !window.confirm(`إلغاء درس ${booking.student.displayName} مع ${booking.tutor.displayName}؟ سيُسترد المبلغ التجريبي بالكامل.`)) return;
    setBusyId(booking.id);
    setNotice(null);
    try {
      await apiMutate(`/bookings/${booking.id}/${action}`, "PATCH");
      setNotice({ ok: true, text: action === "cancel" ? "تم إلغاء الحجز واسترداد المبلغ." : "تم تأكيد إتمام الدرس." });
      onChange?.();
    } catch (error) {
      setNotice({ ok: false, text: error instanceof ApiError && error.status === 409 ? "تغيّرت حالة الحجز بالفعل. تم تحديث القائمة." : "تعذر تنفيذ العملية." });
    } finally {
      setBusyId(null);
      load();
    }
  }

  const now = Date.now();
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="ابحث باسم أو بريد الطالب أو المعلّم" className="min-w-[240px] flex-1 rounded-full bg-[#f6f7f9] px-5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-teal/30" />
        <FilterTabs value={status} options={statusFilters} onChange={(value) => { setStatus(value); setPage(1); }} />
      </div>
      {notice ? <p className={`mb-4 rounded-xl p-3 text-sm font-bold ${notice.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{notice.text}</p> : null}
      {state === "loading" ? <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">جارٍ تحميل الحجوزات…</div> : null}
      {state !== "loading" && state !== "ready" ? <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">تعذر تحميل الحجوزات.</div> : null}
      {state === "ready" && data ? (
        data.items.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-right text-sm">
                <thead>
                  <tr className="border-b border-ink/10 text-xs text-ink/40">
                    <th className="pb-3 font-bold">الطالب</th>
                    <th className="pb-3 font-bold">المعلّم</th>
                    <th className="pb-3 font-bold">الموعد</th>
                    <th className="pb-3 font-bold">المبلغ / العمولة</th>
                    <th className="pb-3 font-bold">الحالة</th>
                    <th className="pb-3 font-bold">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((booking) => {
                    const [label, className] = statusStyles[booking.status] ?? [booking.status, "bg-ink/5 text-ink/50"];
                    const minutes = Math.round((new Date(booking.endsAt).getTime() - new Date(booking.startsAt).getTime()) / 60_000);
                    const active = booking.status === "CONFIRMED" || booking.status === "PENDING_PAYMENT";
                    const canComplete = booking.status === "CONFIRMED" && new Date(booking.endsAt).getTime() <= now;
                    const payment = booking.payments[0]?.status;
                    return (
                      <tr key={booking.id} className="border-b border-ink/5 align-top last:border-0">
                        <td className="py-3"><p className="font-bold">{booking.student.displayName}</p><p className="text-xs text-ink/40" dir="ltr">{booking.student.email}</p></td>
                        <td className="py-3"><p className="font-bold">{booking.tutor.displayName}</p><p className="text-xs text-ink/40" dir="ltr">{booking.tutor.email}</p></td>
                        <td className="py-3 text-ink/60">{formatDateTime(booking.startsAt)}<p className="text-xs text-ink/40">{minutes} دقيقة · {booking.type === "TRIAL" ? "تجريبي" : "عادي"}</p></td>
                        <td className="py-3"><p className="font-bold">{formatMoney(booking.priceMinor, booking.currency)}</p><p className="text-xs text-ink/40">{formatMoney(booking.platformFeeMinor, booking.currency)}{payment ? ` · ${paymentLabels[payment] ?? payment}` : ""}</p></td>
                        <td className="py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}>{label}</span>{booking.cancellationReason ? <p className="mt-1 text-xs text-ink/40">{cancellationLabels[booking.cancellationReason] ?? booking.cancellationReason}</p> : null}</td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            {canComplete ? <button onClick={() => act(booking, "complete")} disabled={busyId === booking.id} className="rounded-full bg-teal px-3 py-1 text-xs font-bold text-white disabled:opacity-50">إتمام</button> : null}
                            {active ? <button onClick={() => act(booking, "cancel")} disabled={busyId === booking.id} className="rounded-full border border-rose-200 px-3 py-1 text-xs font-bold text-rose-700 disabled:opacity-50">إلغاء</button> : null}
                            {!active && !canComplete ? <span className="text-xs text-ink/30">—</span> : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : (
          <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">لا توجد حجوزات مطابقة.</div>
        )
      ) : null}
    </div>
  );
}

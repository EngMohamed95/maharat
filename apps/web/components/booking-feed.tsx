"use client";
import { useText } from "./ui";
import { localText } from "../lib/locale";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  apiGet,
  apiMutate,
  formatDateTime,
  formatMoney,
  stateFromError,
  type LoadState,
} from "../lib/api";

type Booking = {
  id: string;
  course?: { title: string } | null;
  status: string;
  startsAt: string;
  endsAt: string;
  priceMinor: number;
  currency: string;
  student: { displayName: string };
  tutor: { displayName: string };
  payments: { status: string }[];
};

const statusStyles: Record<string, { label: string; className: string }> = {
  CONFIRMED: { label: localText("مؤكد", "Confirmed"), className: "bg-emerald-50 text-emerald-700" },
  PENDING_PAYMENT: {
    label: localText("بانتظار الدفع", "Awaiting payment"),
    className: "bg-amber-50 text-amber-700",
  },
  COMPLETED: { label: localText("مكتمل", "Completed"), className: "bg-sky-50 text-sky-700" },
  CANCELLED: { label: localText("ملغي", "Cancelled"), className: "bg-rose-50 text-rose-700" },
  EXPIRED: { label: localText("منتهي", "Expired"), className: "bg-ink/5 text-ink/50" },
};

const ACTIVE = new Set(["PENDING_PAYMENT", "CONFIRMED"]);

export function BookingFeed({ role, onChange }: { role: "student" | "tutor" | "admin"; onChange?: () => void }) {
  const tx = useText();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(() => {
    apiGet<Booking[]>("/bookings/me?view=" + role)
      .then((rows) => {
        setBookings(rows);
        setState("ready");
      })
      .catch((error) => setState(stateFromError(error)));
  }, [role]);

  useEffect(load, [load]);

  const now = Date.now();
  const visible = useMemo(() => {
    const upcoming = bookings.filter(
      (booking) => ACTIVE.has(booking.status) && new Date(booking.endsAt).getTime() > now,
    );
    if (tab === "upcoming") return upcoming;
    const upcomingIds = new Set(upcoming.map((booking) => booking.id));
    return bookings.filter((booking) => !upcomingIds.has(booking.id)).reverse();
  }, [bookings, tab, now]);

  async function act(booking: Booking, action: "cancel" | "complete") {
    if (action === "complete" && !window.confirm(tx("تأكيد إتمام الدرس؟", "Mark lesson complete?"))) return;
    if (
      action === "cancel" &&
      !window.confirm(
        tx(
          "هل تريد إلغاء هذا الدرس؟ سيُسترد المبلغ التجريبي بالكامل.",
          "Cancel this lesson? The full test payment will be refunded.",
        ),
      )
    )
      return;
    setBusyId(booking.id);
    setRowError(null);
    try {
      await apiMutate(`/bookings/${booking.id}/${action}`, "PATCH");
      load();
      onChange?.();
    } catch (error) {
      const conflict = error instanceof ApiError && error.status === 409;
      setRowError({
        id: booking.id,
        text: conflict
          ? tx(
              "لم يعد هذا الإجراء متاحًا لأن حالة الحجز أو موعده تغيّر. تم تحديث القائمة.",
              "The time or status changed. The list has been refreshed.",
            )
          : tx("تعذر تنفيذ العملية. حاول مرة أخرى.", "Unable to complete action. Try again."),
      });
      if (conflict) load();
    } finally {
      setBusyId(null);
    }
  }

  if (state === "loading")
    return (
      <div className="animate-pulse rounded-2xl bg-ink/5 p-6 text-sm text-ink/45">
        {tx("جارٍ تحميل الحجوزات…", "Loading bookings…")}
      </div>
    );
  if (state === "unauthorized" || state === "forbidden") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm">
        <p className="font-bold text-amber-900">
          {tx("سجّل الدخول بالحساب المناسب لعرض الحجوزات.", "Sign in with the correct account to see bookings.")}
        </p>
        <Link href="/login" className="mt-3 inline-flex rounded-full bg-ink px-5 py-2 font-bold text-white">
          {tx("تسجيل الدخول", "Log in")}
        </Link>
      </div>
    );
  }
  if (state === "error")
    return (
      <div className="rounded-2xl bg-rose-50 p-5 text-sm font-bold text-rose-700">
        {tx("تعذر الاتصال بالـAPI. تأكد من تشغيل المنصة.", "Unable to connect. Try again.")}
      </div>
    );

  return (
    <div>
      <div className="mb-4 inline-flex flex-wrap rounded-xl bg-sand p-1 text-sm font-bold" role="group">
        {(
          [
            ["upcoming", tx("القادمة", "Upcoming")],
            ["history", tx("السابقة والملغاة", "Past & cancelled")],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-1.5 ${tab === key ? "bg-white shadow-sm" : "text-ink/50"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!visible.length ? (
        <div className="rounded-2xl bg-[#f6f7f9] p-6 text-center text-sm text-ink/50">
          {tab === "upcoming"
            ? tx("لا توجد دروس قادمة.", "No upcoming lessons.")
            : tx("لا يوجد سجل دروس سابقة.", "No past lessons.")}
          {tab === "upcoming" && role === "student" ? (
            <Link href="/student/book" className="mr-2 font-bold text-teal">
              {tx("احجز درسًا", "Book a lesson")}
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((booking) => {
            const counterpart =
              role === "student"
                ? booking.tutor.displayName
                : role === "tutor"
                  ? booking.student.displayName
                  : `${booking.student.displayName} ← ${booking.tutor.displayName}`;
            const minutes = Math.round(
              (new Date(booking.endsAt).getTime() - new Date(booking.startsAt).getTime()) / 60_000,
            );
            const status = statusStyles[booking.status] ?? {
              label: booking.status,
              className: "bg-ink/5 text-ink/50",
            };
            const refunded = booking.payments.some((payment) => payment.status === "REFUNDED");
            const canCancel =
              ACTIVE.has(booking.status) && (role === "admin" || new Date(booking.startsAt).getTime() > now);
            const canComplete =
              role !== "student" && booking.status === "CONFIRMED" && new Date(booking.endsAt).getTime() <= now;
            return (
              <article key={booking.id} className="rounded-2xl border border-ink/8 p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-black">{counterpart}</p>
                    <p className="mt-1 text-sm font-bold text-teal">
                      {booking.course?.title ?? tx("درس فردي", "Private lesson")}
                    </p>
                    <p className="mt-1 text-sm text-ink/50">
                      {formatDateTime(booking.startsAt)} · {minutes}
                      {tx(" دقيقة", " min")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-left">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
                        {status.label}
                      </span>
                      <p className="mt-2 text-sm font-black">
                        {formatMoney(booking.priceMinor, booking.currency)}
                        {refunded ? (
                          <span className="mr-1 text-xs font-bold text-ink/40">{tx("(مسترد)", "(refunded)")}</span>
                        ) : null}
                      </p>
                    </div>
                    {role !== "admin" && (
                      <Link
                        className="rounded-full bg-ink px-4 py-2 text-xs font-bold text-white"
                        href={"/lessons/" + booking.id}
                      >
                        {tx("تفاصيل الدرس", "Lesson details")}
                      </Link>
                    )}
                    {canComplete ? (
                      <button
                        onClick={() => act(booking, "complete")}
                        disabled={busyId === booking.id}
                        className="rounded-full bg-teal px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                      >
                        {tx("تأكيد إتمام الدرس", "Mark complete")}
                      </button>
                    ) : null}
                    {canCancel ? (
                      <button
                        onClick={() => act(booking, "cancel")}
                        disabled={busyId === booking.id}
                        className="rounded-full border border-rose-200 px-4 py-2 text-xs font-bold text-rose-700 disabled:opacity-60"
                      >
                        {tx("إلغاء", "Cancel")}
                      </button>
                    ) : null}
                  </div>
                </div>
                {rowError?.id === booking.id ? (
                  <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{rowError.text}</p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

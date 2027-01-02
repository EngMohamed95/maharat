"use client";
import { useText } from "./ui";
import { localText } from "../lib/locale";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiGet, apiMutate, formatDateTime } from "../lib/api";
import { zoneLabel } from "../lib/regions";
import { Classroom } from "./classroom";
import { DisputePanel, RecordingPanel } from "./lesson-extras";
import { dashboardRole, useAccount } from "./account";
import { DashboardShell } from "./dashboard-shell";

type Person = { id: string; displayName: string };
type Details = {
  token: string | null;
  canEnter: boolean;
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  now: number;
  side: "student" | "tutor";
  course: { id: string; title: string } | null;
  student: Person;
  tutor: Person;
  currency: string;
  priceMinor: number;
  review: { rating: number; comment: string } | null;
  lessonSession: { tutorNotes: string | null } | null;
};
const button = "rounded-2xl bg-ink px-5 py-3 text-center font-bold text-white disabled:opacity-50";
const card = "rounded-3xl bg-white p-6 shadow-sm sm:p-8";
const labels: Record<string, string> = {
  CANCELLED: localText("الحجز ملغي", "Booking cancelled"),
  EXPIRED: localText("انتهت مهلة الحجز", "Booking expired"),
  COMPLETED: localText("اكتمل الدرس", "Lesson completed"),
  PENDING_PAYMENT: localText("قيد الانتظار", "Pending"),
};

function calendar(b: Details) {
  const stamp = (date: string) => new Date(date).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const url = location.origin + "/lessons/" + b.token + "?join=1";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Maharat//Lessons//AR",
    "BEGIN:VEVENT",
    "UID:" + b.id + "@maharat",
    "DTSTAMP:" + stamp(new Date().toISOString()),
    "DTSTART:" + stamp(b.startsAt),
    "DTEND:" + stamp(b.endsAt),
    localText("SUMMARY:درس فردي على مهارات", "SUMMARY:Private lesson on Maharat"),
    "URL:" + url,
    "DESCRIPTION:" + url,
    ...["P1D", "PT1H", "PT10M"].flatMap((t) => [
      "BEGIN:VALARM",
      "TRIGGER:-" + t,
      "ACTION:DISPLAY",
      localText("DESCRIPTION:موعد درس مهارات", "DESCRIPTION:Maharat lesson"),
      "END:VALARM",
    ]),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  a.download = "maharat-" + b.id.slice(0, 8) + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function clock(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(seconds / 86400);
  const text = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return (
    <>
      {days > 0 && (
        <span className="text-xl">
          {days}
          {localText(" يوم ", " days ")}
        </span>
      )}
      <bdi dir="ltr">{text}</bdi>
    </>
  );
}

export function Lesson({ id, confirmed, join }: { id: string; confirmed: boolean; join: boolean }) {
  const tx = useText();
  const { account } = useAccount();
  const [b, setBooking] = useState<Details>();
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(0);
  const [room, setRoom] = useState<boolean | null>(join && id.startsWith("v1_") ? null : false);
  const [copy, setCopy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const path = "/lessons/" + encodeURIComponent(id);
  const loaded = useRef(false);
  const load = useCallback(async () => {
    try {
      const data = await apiGet<Details>(path);
      setRoom((current) => data.canEnter && (current ?? true));
      setOffset(data.now - Date.now());
      setNow(data.now);
      setBooking((old) =>
        old?.token && data.token && old.endsAt === data.endsAt ? { ...data, token: old.token } : data,
      );
      loaded.current = true;
      setError("");
    } catch (e) {
      const refused = e instanceof ApiError && [401, 403, 404].includes(e.status);
      // A dropped request must not close a running classroom or hide the lesson. The next refresh retries.
      if (!refused && loaded.current) return;
      setRoom(false);
      setError(
        e instanceof ApiError && [401, 403, 404].includes(e.status)
          ? tx(
              "الدرس غير متاح لهذا الحساب. سجّل الدخول بالحساب المرتبط بالحجز.",
              "Sign in with the account linked to this booking.",
            )
          : tx("تعذّر تحميل الدرس. تحقّق من الاتصال.", "Unable to load lesson. Check connection."),
      );
    }
  }, [path]);
  useEffect(() => {
    void load();
    const sync = setInterval(load, 15000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(sync);
      window.removeEventListener("focus", load);
    };
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(timer);
  }, [offset]);

  async function action(type: "cancel" | "complete" | "review" | "notes", body?: unknown) {
    if (type === "complete" && !confirm(tx("تأكيد إتمام الدرس؟", "Mark lesson complete?"))) return;
    if (
      type === "cancel" &&
      !confirm(tx("إلغاء الدرس؟", "Cancel lesson?"))
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      if (type === "cancel" || type === "complete") await apiMutate("/bookings/" + b!.id + "/" + type, "PATCH");
      else await apiMutate("/lessons/" + b!.id + "/" + type, "POST", body);
      setMessage(
        {
          cancel: tx("تم إلغاء الحجز.", "Booking cancelled."),
          complete: tx("تم تسجيل إتمام الدرس.", "Lesson completed."),
          review: tx("شكرًا لتقييمك.", "Thanks for your review."),
          notes: tx("تم حفظ الملاحظات ومشاركتها مع الطالب.", "Notes saved and shared with the student."),
        }[type],
      );
    } catch {
      setMessage(
        tx(
          "تعذّر تنفيذ الطلب. راجع حالة الدرس وحاول مجددًا.",
          "Could not complete request. Check lesson status and retry.",
        ),
      );
    } finally {
      await load();
      setBusy(false);
    }
  }

  // Lesson pages open inside the dashboard of the side the viewer is on (student or tutor).
  const role = b?.side ?? (account ? dashboardRole(account) : "student");
  if (error || !b)
    return (
      <DashboardShell
        role={role}
        title={tx("تفاصيل الدرس", "Lesson details")}
        subtitle={tx("موعد الدرس وحالته والفصل الافتراضي.", "Time, status and virtual classroom.")}
        user={account}
      >
        <div className="max-w-lg space-y-5 rounded-3xl bg-white p-8 shadow-sm">
          <p>{error || tx("جارٍ تحميل الدرس…", "Loading lesson…")}</p>
          {error && (
            <div className="flex gap-4">
              <Link href={"/login?lesson=" + encodeURIComponent(id)} className={button}>
                {tx("تسجيل الدخول", "Log in")}
              </Link>
              <button onClick={load}>{tx("إعادة المحاولة", "Retry")}</button>
            </div>
          )}
        </div>
      </DashboardShell>
    );

  const start = Date.parse(b.startsAt),
    end = Date.parse(b.endsAt);
  const active = b.status === "CONFIRMED",
    ended = now >= end,
    early = now < start;
  const open = !!b.token && active && now >= start - 600000 && !ended;
  const student = b.side === "student";
  const other = student ? b.tutor : b.student;
  const heading = active
    ? ended
      ? tx("انتهى وقت الدرس", "Lesson ended")
      : !early
        ? tx("الدرس جارٍ الآن", "Lesson in progress")
        : confirmed
          ? tx("تم تأكيد حجزك", "Booking confirmed")
          : tx("درس مؤكد", "Confirmed lesson")
    : labels[b.status];
  const notes = b.lessonSession?.tutorNotes;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (student) void action("review", { rating: Number(fields.get("rating")), comment: fields.get("comment") });
    else void action("notes", { notes: fields.get("notes") });
  };

  if (room && open && b.token)
    return (
      <Classroom
        title={b.course?.title ?? tx("درس فردي", "Private lesson")}
        id={b.token}
        lesson={{ id: b.id, tutor: !student, studentId: b.student.id }}
        name={other.displayName}
        remaining={clock(early ? start - now : end - now)}
        early={early}
        onLeave={() => {
          setRoom(false);
          void load();
        }}
      />
    );

  return (
    <DashboardShell
      role={role}
      title={tx("تفاصيل الدرس", "Lesson details")}
      subtitle={(b.course?.title ?? tx("درس فردي", "Private lesson")) + tx(" مع ", " with ") + other.displayName}
      user={account}
    >
      <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        <section className={card}>
          <p className="font-bold text-teal">
            {b.course?.title ?? tx("درس فردي", "Private lesson")} · <bdi>#{b.id.slice(0, 8)}</bdi>
          </p>
          <h2 className="mt-3 text-3xl font-black" role="status">
            {heading}
          </h2>
          <p className="mt-6 break-words rounded-2xl bg-sand p-5 text-xl font-bold">
            {student ? tx("المعلّم", "Tutor") : tx("الطالب", "Student")} · {other.displayName}
          </p>
          <dl className="my-5 divide-y divide-ink/10">
            {[
              [zoneLabel(), formatDateTime(b.startsAt)],
              [tx("المدة", "Length"), (end - start) / 60000 + tx(" دقيقة", " min")],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-2 py-4">
                <dt>{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {active && early && (
            <div className="flex flex-wrap justify-between gap-3 text-sm font-bold">
              {b.token && (
                <button onClick={() => calendar(b)} className="text-teal">
                  {tx("＋ إضافة للتقويم مع تذكيرات", "＋ Add to calendar with reminders")}
                </button>
              )}
              <button disabled={busy} onClick={() => action("cancel")} className="text-rose-700">
                {tx("إلغاء الحجز", "Cancel booking")}
              </button>
            </div>
          )}
          {b.status === "PENDING_PAYMENT" && student && (
            <Link href="/student/invoices" className={button + " mt-4 block"}>{tx("إكمال الدفع لتأكيد الدرس", "Pay to confirm the lesson")}</Link>
          )}
          {student && (
            <Link
              href={"/student/book/" + b.tutor.id + (b.course ? "?course=" + b.course.id : "") + "#booking"}
              className="mt-6 block font-bold text-teal"
            >
              {tx("احجز درسًا آخر مع نفس المعلّم ←", "Book another lesson with this tutor →")}
            </Link>
          )}
        </section>
        <aside className="space-y-5">
          {active && !ended && (
            <div className="rounded-[2rem] bg-ink p-7 text-center text-white shadow-card">
              <p className="text-sm font-bold">
                {early ? tx("باقي على بداية الدرس", "Starts in") : tx("الوقت المتبقي في الدرس", "Time left")}
              </p>
              <div role="timer" className="my-5 text-4xl font-black tabular-nums">
                {clock(early ? start - now : end - now)}
              </div>
              <button
                disabled={!open}
                onClick={() => setRoom(true)}
                className="w-full rounded-2xl bg-coral p-4 font-black text-ink disabled:bg-white/15 disabled:text-white"
              >
                {tx("دخول الفصل", "Enter classroom")}
              </button>
              {b.token && (
                <button
                  className="mt-4 rounded-xl border border-white/30 px-5 py-2 font-bold"
                  onClick={async () => {
                    const url = location.origin + "/lessons/" + b.token + "?join=1";
                    try {
                      await navigator.clipboard.writeText(url);
                      setCopy(tx("تم نسخ رابط الفصل", "Classroom link copied"));
                    } catch {
                      setCopy(url);
                    }
                  }}
                >
                  {tx("نسخ رابطك الشخصي", "Copy personal link")}
                </button>
              )}
              <p role="status" className="break-all text-sm select-all">
                {copy}
              </p>
              <p className="mt-4 text-sm leading-7 text-white/80">
                {!b.token
                  ? tx(
                      "رابط الحصة غير متاح حاليًا.", "The classroom link is currently unavailable.",
                    )
                  : open
                    ? tx(
                        "الفصل مفتوح الآن. الكاميرا والميكروفون مغلقان عند الدخول.",
                        "Classroom open. Camera and mic off on entry.",
                      )
                    : tx("يفتح الفصل قبل الموعد بعشر دقائق.", "Opens 10 minutes before the lesson.")}
              </p>
            </div>
          )}
          {active && ended && (
            <div className={card}>
              {student ? (
                tx(
                  "في انتظار تأكيد المعلّم لإتمام الدرس قبل التقييم.",
                  "Wait for the tutor to mark the lesson complete before reviewing.",
                )
              ) : (
                <button className={button} disabled={busy} onClick={() => action("complete")}>
                  {tx("تأكيد إتمام الدرس", "Mark complete")}
                </button>
              )}
            </div>
          )}
          {b.status === "COMPLETED" && (
            <section className={card}>
              {student && notes && (
                <div className="mb-6">
                  <h2 className="font-black">{tx("ملاحظات المعلّم والواجب", "Tutor notes and homework")}</h2>
                  <p className="mt-2 whitespace-pre-wrap break-words">{notes}</p>
                </div>
              )}
              {b.review && (
                <p className="mb-4 break-words font-bold">
                  {tx("تقييم الدرس · ", "Lesson rating · ")}
                  {b.review.rating} / 5<br />
                  {b.review.comment}
                </p>
              )}
              {(!student || !b.review) && (
                <form onSubmit={submit} className="grid gap-4">
                  <h2 className="text-xl font-black">
                    {student
                      ? tx("كيف كان الدرس؟", "How was the lesson?")
                      : tx("ملاحظات وواجب للطالب", "Notes and homework")}
                  </h2>
                  {student && (
                    <select
                      name="rating"
                      aria-label={tx("التقييم", "Rating")}
                      className="rounded-xl border p-3"
                      required
                      defaultValue=""
                    >
                      <option value="">{tx("اختر تقييمك", "Choose rating")}</option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          {n}
                          {tx(" من 5", " out of 5")}
                        </option>
                      ))}
                    </select>
                  )}
                  <textarea
                    aria-label={tx("ملاحظات", "Notes")}
                    name={student ? "comment" : "notes"}
                    required={!student}
                    defaultValue={student ? "" : (notes ?? "")}
                    maxLength={student ? 1500 : 4000}
                    rows={4}
                    className="min-w-0 rounded-xl border p-4"
                    placeholder={
                      student
                        ? tx("تعليق اختياري", "Optional comment")
                        : tx("ملاحظاتك هتظهر للطالب", "Visible to the student")
                    }
                  />
                  <button disabled={busy} className={button}>
                    {student
                      ? tx("إرسال التقييم", "Submit rating")
                      : tx("حفظ ومشاركة الملاحظات", "Save and share notes")}
                  </button>
                </form>
              )}
            </section>
          )}
          {(b.status === "COMPLETED" || (active && ended)) && <RecordingPanel id={b.id} tutor={!student} />}
          {student && b.priceMinor > 0 && !early && ["COMPLETED", "CONFIRMED", "CANCELLED"].includes(b.status) && <DisputePanel id={b.id} />}
          <p role="status" className="font-bold">
            {message}
          </p>
        </aside>
      </div>
    </DashboardShell>
  );
}

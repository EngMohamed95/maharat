"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Video,
  Users,
} from "lucide-react";
import { apiGet } from "../lib/api";
import { zoneLabel } from "../lib/regions";
import { useText, Notice } from "./ui";
import type { TutorSummary } from "./use-dashboard";

type Booking = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  student: { displayName: string };
  tutor: { id: string };
  course?: { title: string } | null;
  currency: string;
  priceMinor: number;
  type: string;
};
const iso = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const key = (s: string | Date) => iso.format(new Date(s));
const stamp = (s: string) => clock.format(new Date(s));
const minutes = (s: string) => {
  const [hour, min] = stamp(s).split(":").map(Number);
  return hour * 60 + min;
};
function advance(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function monday(date: string) {
  return advance(date, -((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7));
}
function range(b: Booking) {
  return stamp(b.startsAt) + " – " + stamp(b.endsAt);
}
function initial(name: string) {
  return Array.from(name.trim())[0];
}
function useBookings(id: string) {
  const [result, set] = useState<Booking[] | null>();
  const [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const rows = await apiGet<Booking[]>("/bookings/me?view=tutor");
        if (active)
          set(
            rows
              .filter((b) => b.tutor.id === id && ["CONFIRMED", "COMPLETED"].includes(b.status))
              .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
          );
      } catch {
        if (active) set(null);
      }
    }
    set(undefined);
    void load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [id, retry]);
  return { result, retry: () => refresh((n) => n + 1) };
}

/** Counts down to the next lesson and opens its classroom from ten minutes before the start. */
function NextLesson({ next }: { next?: Booking }) {
  const t = useText();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!next) return null;
  const start = Date.parse(next.startsAt);
  const left = Math.max(0, Math.ceil((start - now) / 1000));
  const days = Math.floor(left / 86400);
  const text = [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60].map((n) => String(n).padStart(2, "0")).join(":");
  const open = now >= start - 600000;
  return (
    <section className="next-lesson">
      <div className="min-w-0">
        <p>{t("الدرس القادم مع ", "Next lesson with ")}<b><bdi>{next.student.displayName}</bdi></b> · {next.course?.title || t("درس فردي", "Private lesson")} <PriceTag booking={next} /></p>
        <strong role="timer">{left ? <>{days > 0 && <span>{days} {t("يوم", "d")} </span>}<bdi dir="ltr">{text}</bdi></> : t("بدأ الآن", "Started")}</strong>
      </div>
      <Link className="btn" href={"/lessons/" + next.id}>{open ? t("ادخل القاعة الآن", "Join classroom") : t("تفاصيل الدرس", "Lesson details")}</Link>
    </section>
  );
}
function PriceTag({ booking }: { booking: Booking }) {
  const t = useText();
  const paid = booking.priceMinor > 0;
  return <span className={"price-tag " + (paid ? "paid" : "free")}>{booking.type === "TRIAL" ? t("تجريبي", "Trial") : paid ? t("مدفوع", "Paid") : t("مجاني", "Free")}</span>;
}

export function TutorOverview({ data }: { data: TutorSummary }) {
  const t = useText();
  const { result, retry } = useBookings(data.user.id);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const today = key(now),
    locale = t("ar-EG-u-nu-latn", "en-GB");
  const stats = data.stats;
  const rows = result ?? [];
  const todays = rows.filter((b) => key(b.startsAt) === today);
  const next = rows.find((b) => Date.parse(b.endsAt) > now.getTime() && b.status === "CONFIRMED");
  const month = rows.filter((b) => key(b.startsAt).slice(0, 7) === today.slice(0, 7));
  const hours = rows.reduce((sum, b) => sum + (Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 3600000, 0);
  const cards = [
    {
      icon: Video,
      label: t("عدد الدروس", "Lessons"),
      value: result ? rows.length : "—",
      unit: t("درسًا", "lessons"),
    },
    { icon: Users, label: t("عدد الطلاب", "Students"), value: stats.activeStudents, unit: t("طالبًا", "students") },
    {
      icon: Clock,
      label: t("إجمالي الساعات", "Total hours"),
      value: result ? Number(hours.toFixed(2)) : "—",
      unit: t("ساعة", "hours"),
    },
    { icon: BookOpen, label: t("دروس الشهر", "Lessons this month"), value: result ? month.length : "—", unit: "" },
  ];
  return (
    <>
      <NextLesson next={next} />
      <div className="kpis tutor-stats">
        {cards.map(({ icon: Icon, label, value, unit }) => (
          <article className="kpi" key={label}>
            <i>
              <Icon size={28} />
            </i>
            <div>
              <span>{label}</span>
              <strong>
                <bdi>{value}</bdi> <small>{unit}</small>
              </strong>
            </div>
          </article>
        ))}
      </div>
      {result === null && (
        <Notice error>
          {t("تعذّر تحميل الدروس. ", "Could not load lessons. ")}
          <button onClick={retry}>{t("أعد المحاولة", "Retry")}</button>
        </Notice>
      )}
      <div className="tutor-layout">
        <section className="board-box today">
          <h2>
            <CalendarDays />
            {t("دروس اليوم", "Today’s lessons")}
          </h2>
          <p>
            {now.toLocaleDateString(locale, {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          {!result ? (
            <div className="h-32 rounded-xl bg-sand" aria-busy={result === undefined} />
          ) : (
            <>
              {!todays.length && <p className="quiet">{t("لا توجد دروس اليوم", "No lessons today")}</p>}
              {!todays.length && next && <h3>{t("الدرس القادم", "Next lesson")}</h3>}
              <div className="today-list">
                {(todays.length ? todays : next ? [next] : []).map((b) => (
                  <Link href={"/lessons/" + b.id} key={b.id}>
                    <b>{initial(b.student.displayName)}</b>
                    <div>
                      <strong>{b.student.displayName}</strong>
                      <p>{b.course?.title || t("درس فردي", "Private lesson")}</p>
                      {key(b.startsAt) !== today && (
                        <p>
                          {new Date(b.startsAt).toLocaleDateString(locale, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                          })}
                        </p>
                      )}
                      <span>
                        <Clock size={14} />
                        <bdi dir="ltr">{range(b)}</bdi>
                      </span>
                    </div>
                    <i>
                      <Video size={21} />
                    </i>
                  </Link>
                ))}
              </div>
              {!todays.length && !next && (
                <Link className="quiet-link" href="/tutor/lessons">
                  {t("عرض الحجوزات", "View bookings")}
                </Link>
              )}
            </>
          )}
        </section>
        <section className="board-box">
          <h2><BookOpen />{t("كورساتي", "My courses")}</h2>
          <p>{t("افتح كورس مجاني الآن أو حدّد مواعيد الحصص مسبقًا.", "Open a free course now or schedule sessions for later.")}</p>
          <Link className="btn mt-4" href="/tutor/courses">{t("إدارة الكورسات", "Manage courses")}</Link>
        </section>
        <Week rows={rows} today={today} next={next} locale={locale} loading={result === undefined} />
      </div>
    </>
  );
}

function Week({
  rows,
  today,
  next,
  locale,
  loading,
}: {
  rows: Booking[];
  today: string;
  next?: Booking;
  locale: string;
  loading: boolean;
}) {
  const t = useText();
  const [anchor, move] = useState<string>();
  const start = monday(anchor ?? today);
  const days = Array.from({ length: 7 }, (_, i) => advance(start, i));
  const format = (s: string, options: Intl.DateTimeFormatOptions) =>
    new Date(s + "T12:00:00Z").toLocaleDateString(locale, { ...options, timeZone: "UTC" });
  const slots = days.map((date) =>
    rows
      .filter((b) => key(b.startsAt) <= date && key(b.endsAt) >= date)
      .map((b) => {
        const from = key(b.startsAt) === date ? minutes(b.startsAt) : 0;
        const to = key(b.endsAt) === date ? minutes(b.endsAt) : 1440;
        return { b, from, to: to < from ? from + (Date.parse(b.endsAt) - Date.parse(b.startsAt)) / 60000 : to };
      })
      .filter((slot) => slot.to > slot.from),
  );
  const first = Math.min(9, ...slots.flat().map((x) => Math.floor(x.from / 60)));
  const end = Math.max(21, ...slots.flat().map((x) => Math.ceil(x.to / 60)));
  const hours = Array.from({ length: end - first }, (_, i) => first + i);
  const active = anchor ?? today;
  return (
    <section id="schedule" className="board-box timetable" aria-busy={loading}>
      <header>
        <div>
          <h2>
            <CalendarDays />
            {t("الجدول الأسبوعي", "Weekly schedule")}
          </h2>
          <p aria-live="polite">
            {format(start, { day: "numeric", month: "short" })} –{" "}
            {format(days[6], { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </div>
        <div className="week-tools">
          <button onClick={() => move(undefined)}>{t("هذا الأسبوع", "This week")}</button>
          <button aria-label={t("الأسبوع السابق", "Previous week")} onClick={() => move(advance(active, -7))}>
            <ChevronRight />
          </button>
          <button aria-label={t("الأسبوع التالي", "Next week")} onClick={() => move(advance(active, 7))}>
            <ChevronLeft />
          </button>
        </div>
      </header>
      <div
        className="week-scroll"
        tabIndex={0}
        role="region"
        aria-label={t("مواعيد الدروس ", "Lessons, ") + zoneLabel()}
      >
        <div className="planner" style={{ "--hours": hours.length } as React.CSSProperties}>
          <div className="time-column">
            <strong>{t("الوقت", "Time")}</strong>
            {hours.map((h) => (
              <span key={h} dir="ltr">
                {String(h).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {days.map((d, i) => (
            <div key={d} className="day-column" aria-current={d === today ? "date" : undefined}>
              <strong>
                {format(d, { weekday: locale.startsWith("ar") ? "long" : "short" })}
                <small>{format(d, { day: "numeric", month: "short" })}</small>
              </strong>
              <div className="track">
                {slots[i].map(({ b, from, to }) => {
                  const title = [
                    b.student.displayName,
                    b.course?.title || t("درس فردي", "Private lesson"),
                    b.type === "TRIAL" ? t("تجريبي", "Trial") : b.priceMinor > 0 ? t("مدفوع", "Paid") : t("مجاني", "Free"),
                    range(b),
                  ].join(" · ");
                  return (
                    <Link
                      key={b.id}
                      aria-label={title}
                      title={title}
                      href={"/lessons/" + b.id}
                      className={b.priceMinor > 0 ? "violet" : "sea"}
                      style={{
                        top: ((from - first * 60) / 60 / hours.length) * 100 + "%",
                        height: ((to - from) / 60 / hours.length) * 100 + "%",
                      }}
                    >
                      <span>{b.student.displayName}</span>
                      {to - from >= 45 && <small dir="ltr">{range(b)}</small>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <footer>
        <span>{zoneLabel()}</span>
        <span className="legend"><i className="violet" />{t("حصة مدفوعة", "Paid")}<i className="sea" />{t("حصة مجانية", "Free")}</span>
        {next && monday(key(next.startsAt)) !== start && (
          <button onClick={() => move(key(next.startsAt))}>{t("انتقل للدرس القادم", "Go to next lesson")}</button>
        )}
      </footer>
    </section>
  );
}

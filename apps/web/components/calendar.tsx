"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { apiGet, formatDateTime } from "../lib/api";
import { zoneLabel } from "../lib/regions";
import { useText, Notice } from "./ui";

type Lesson = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  student: { displayName: string };
  tutor: { displayName: string };
};
const localDay = new Intl.DateTimeFormat("sv-SE", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateKey = (dt: Date) => dt.toISOString().slice(0, 10);
export function Schedule({ role }: { role: "tutor" | "student" }) {
  const t = useText(),
    locale = t("ar-EG", "en-GB");
  const [lessons, set] = useState<Lesson[] | null>(),
    [month, toggle] = useState(false);
  const [day, select] = useState(() => localDay.format(new Date()));
  useEffect(() => {
    let live = true;
    apiGet<Lesson[]>("/bookings/me?view=" + role)
      .then((rows) => {
        if (!live) return;
        const upcoming = rows
          .filter((l) => l.status === "CONFIRMED" && Date.parse(l.endsAt) > Date.now())
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        set(upcoming);
        if (upcoming[0]) select(localDay.format(new Date(upcoming[0].startsAt)));
      })
      .catch(() => {
        if (live) set(null);
      });
    return () => {
      live = false;
    };
  }, [role]);
  if (!lessons)
    return (
      <Notice error={lessons === null}>
        {lessons === null ? t("تعذّر عرض الجدول", "Unable to load schedule") : t("جارٍ التحميل…", "Loading…")}
      </Notice>
    );
  const cursor = new Date(day + "T12:00:00Z"),
    y = cursor.getUTCFullYear(),
    m = cursor.getUTCMonth();
  const first = new Date(Date.UTC(y, m, 1, 12));
  const start = month ? 1 : cursor.getUTCDate() - cursor.getUTCDay();
  const count = month ? new Date(Date.UTC(y, m + 1, 0)).getUTCDate() : 7;
  const move = (n: number) =>
    select(dateKey(new Date(Date.UTC(y, m + (month ? n : 0), month ? 1 : cursor.getUTCDate() + 7 * n, 12))));
  const on = (key: string) => lessons.filter((l) => localDay.format(new Date(l.startsAt)) === key);
  return (
    <section className="card schedule">
      <header>
        <h2>
          <CalendarDays size={21} />
          {t("جدول الدروس", "Lesson calendar")}
        </h2>
        <button className="chip" onClick={() => toggle(!month)}>
          {month ? t("عرض الأسبوع", "Week view") : t("عرض الشهر", "Month view")}
        </button>
      </header>
      <div className="pager">
        <button aria-label={t("السابق", "Previous")} onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <strong>{cursor.toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
        <button aria-label={t("التالي", "Next")} onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="week">
        {Array.from({ length: count }, (_, i) => {
          const d = new Date(Date.UTC(y, m, start + i, 12)),
            key = dateKey(d),
            num = on(key).length;
          return (
            <button
              key={key}
              style={{ gridColumn: i === 0 && month ? first.getUTCDay() + 1 : undefined }}
              aria-pressed={day === key}
              onClick={() => select(key)}
              aria-label={d.toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "full" }) + " · " + num}
            >
              <small>{d.toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" })}</small>
              {d.getUTCDate()}
              {num > 0 && <sup>•</sup>}
            </button>
          );
        })}
      </div>
      <p className="text-sm my-3">{t("الدروس المؤكدة · ", "Confirmed lessons · ") + zoneLabel()}</p>
      {on(day).map((l) => (
        <Link href={"/lessons/" + l.id} key={l.id} className="block rounded-xl bg-sand p-3 mt-2">
          <b>{(role === "student" ? l.tutor : l.student).displayName}</b>
          <br />
          {formatDateTime(l.startsAt)} · {(Date.parse(l.endsAt) - Date.parse(l.startsAt)) / 60000}{" "}
          {t("دقيقة", "min")}
        </Link>
      ))}
      {!on(day).length && <p>{t("لا توجد دروس قادمة لهذا اليوم.", "No upcoming lessons on this day.")}</p>}
      <Link className="mt-4 inline-block text-teal font-bold" href={"/" + role + "/lessons"}>
        {t("كل المواعيد", "All lessons")}
      </Link>
    </section>
  );
}

"use client";
import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiGet, formatDateTime } from "../lib/api";
import { useText } from "./ui";
type Reminder = { id: string; token: string; name: string; start: number; end: number };
export function LessonAlerts() {
  const t = useText();
  const [open, set] = useState(false),
    [lessons, show] = useState<Reminder[] | null>();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    show(undefined);
    apiGet<{ lessons: Reminder[]; now: number }>("/lessons/reminders")
      .then(({ lessons, now }) => {
        if (live) show(lessons.filter((l) => l.end > now));
      })
      .catch(() => {
        if (live) show(null);
      });
    function dismiss(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) set(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => {
      live = false;
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [open]);
  return (
    <div
      className="lesson-alerts"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          set(false);
          ref.current?.querySelector("button")?.focus();
        }
      }}
    >
      <button aria-label={t("تذكيرات الدروس", "Lesson reminders")} aria-expanded={open} onClick={() => set(!open)}>
        <Bell size={21} />
      </button>
      {open && (
        <div className="card" role="status">
          <strong>{t("تذكيرات الدروس", "Lesson reminders")}</strong>
          {lessons?.length ? (
            lessons.map((l) => (
              <Link className="block mt-3 text-teal" key={l.id} href={"/lessons/" + l.token}>
                {l.name} · {formatDateTime(new Date(l.start))}
              </Link>
            ))
          ) : (
            <p>
              {lessons === null
                ? t("تعذّر عرض التذكيرات", "Unable to load reminders")
                : lessons
                  ? t("لا توجد تذكيرات الآن", "No reminders right now")
                  : t("جارٍ التحميل…", "Loading…")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

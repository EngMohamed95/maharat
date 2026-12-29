"use client";
import { useText } from "./ui";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiGet, apiMutate, ApiError, formatDateTime } from "../lib/api";
import { COURSE_STARTED } from "./course-ring";
import { Panel } from "./dashboard-shell";
import {
  GroupCourseForm,
  LearningGroupCard,
  LearningGroupCourse,
  TeachingGroupCard,
  TeachingGroupCourse,
} from "./group-courses";

type Lesson = { id: string; startsAt: string; status: string; student?: { id: string; displayName: string } };
type Course = {
  id: string;
  title: string;
  description?: string;
  kind: "PRIVATE" | "GROUP";
  status?: string;
  tutorId?: string;
  tutor?: { displayName: string };
  bookings: Lesson[];
};
const field = "mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal";

function Roster({ lessons }: { lessons: Lesson[] }) {
  const tx = useText();
  const students = new Map<string, { name: string; lessons: Lesson[] }>();
  for (const lesson of lessons) {
    const person = lesson.student;
    if (!person) continue;
    if (!students.has(person.id)) students.set(person.id, { name: person.displayName, lessons: [] });
    students.get(person.id)!.lessons.push(lesson);
  }
  if (!students.size)
    return (
      <p className="mt-3 text-sm text-ink/60">
        {tx("لا يوجد طلاب مشتركين حتى الآن.", "No students enrolled yet.")}
      </p>
    );
  return (
    <div className="mt-4">
      <h4 className="mb-2 text-sm font-bold text-teal">
        {tx("الطلاب المشتركون (", "Enrolled students (")}
        {students.size})
      </h4>
      {[...students].map(([id, student]) => (
        <details key={id} className="border-t border-ink/10 py-3">
          <summary className="cursor-pointer text-sm font-bold">
            {student.name}
            {tx(" · عدد الدروس ", " · Lessons ")}
            {student.lessons.length}
          </summary>
          <Dates lessons={student.lessons} />
        </details>
      ))}
    </div>
  );
}

function Dates({ lessons }: { lessons: Lesson[] }) {
  const tx = useText();
  return (
    <ul className="mt-3 grid max-h-60 gap-2 overflow-y-auto">
      {lessons.map((l) => (
        <li key={l.id}>
          <Link
            className="flex flex-wrap justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm hover:text-teal"
            href={"/lessons/" + l.id}
          >
            <span>{formatDateTime(l.startsAt)}</span>
            <span className="font-bold">
              {l.status === "COMPLETED" ? tx("مكتمل", "Completed") : tx("تفاصيل الدرس", "Lesson details")} ←
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Courses({ teaching = false, version }: { teaching?: boolean; version?: object }) {
  const tx = useText();
  const [rows, setRows] = useState<Course[]>();
  const [creating, setCreating] = useState<false | "PRIVATE" | "GROUP">(false);
  const [error, setError] = useState("");
  const [loadingError, setLoadingError] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    try {
      const data = await apiGet<Course[]>(teaching ? "/courses/teaching" : "/courses/learning");
      setRows(data);
      setLoadingError(false);
    } catch {
      setRows(undefined);
      setLoadingError(true);
    }
  }, [teaching]);
  useEffect(() => {
    void load();
    window.addEventListener("focus", load);
    window.addEventListener(COURSE_STARTED, load);
    return () => {
      window.removeEventListener("focus", load);
      window.removeEventListener(COURSE_STARTED, load);
    };
  }, [load, version]);

  const waiting = rows?.some(row => row.kind === "GROUP" && row.status === "OPEN");
  useEffect(() => {
    if (!waiting || creating) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [waiting, creating, load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await apiMutate("/courses", "POST", {
        title: String(data.get("title")).trim(),
        description: data.get("description"),
      });
      setCreating(false);
      await load();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? tx("عندك كورس بنفس الاسم. اختر اسمًا آخر.", "You already have a course with this name.")
          : tx("تعذّر إنشاء الكورس. راجع الاسم وحاول مجددًا.", "Could not create course. Check the name and retry."),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <Panel
        title={
          teaching ? tx("كورساتي وطلابي", "Courses & students") : tx("الكورسات المشترك فيها", "Enrolled courses")
        }
        action={
          teaching ? (
            <button
              onClick={() => {
                setCreating(creating ? false : "GROUP");
                setError("");
              }}
              disabled={saving}
              className="min-h-11 rounded-full bg-teal px-4 py-2 text-sm font-bold text-white"
            >
              {creating ? tx("إلغاء", "Cancel") : tx("＋ إضافة كورس", "＋ Add course")}
            </button>
          ) : (
            <Link href="/student/groups" className="text-sm font-bold text-teal">
              {tx("الكورسات الجماعية ←", "Group courses →")}
            </Link>
          )
        }
      >
        {creating && (
          <div className="mb-5 rounded-2xl bg-sand p-3 sm:p-5">
            <div
              role="radiogroup"
              aria-label={tx("نوع الكورس", "Course type")}
              className="mb-5 grid gap-2 sm:grid-cols-2"
            >
              {(
                [
                  [
                    "GROUP",
                    tx("كورس جماعي", "Group course"),
                    tx(
                      "افتح كورس مجاني الآن أو اختار مواعيد الحصص.", "Open a free course now or schedule sessions.",
                    ),
                  ],
                  [
                    "PRIVATE",
                    tx("دروس فردية", "Private lessons"),
                    tx(
                      "الطالب يحجز درس مجاني في مواعيدك المتاحة.", "Students book free lessons during your available hours.",
                    ),
                  ],
                ] as const
              ).map(([kind, label, hint]) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={creating === kind}
                  key={kind}
                  onClick={() => {
                    setCreating(kind);
                    setError("");
                  }}
                  className={
                    "rounded-xl border-2 p-4 text-start " +
                    (creating === kind ? "border-teal bg-white" : "border-transparent bg-white/60")
                  }
                >
                  <b className="block">{label}</b>
                  <span className="mt-1 block text-sm text-ink/60">{hint}</span>
                </button>
              ))}
            </div>
            {creating === "GROUP" ? (
              <GroupCourseForm
                onCreated={() => {
                  setCreating(false);
                  void load();
                }}
              />
            ) : (
              <form onSubmit={create} className="grid gap-4 text-sm font-bold">
                <label>
                  {tx("اسم الكورس", "Course name")}
                  <input
                    className={field}
                    name="title"
                    placeholder={tx("مثال: محادثة إنجليزية للمبتدئين", "Example – Beginner English conversation")}
                    required
                    minLength={2}
                    maxLength={120}
                  />
                </label>
                <label>
                  {tx("وصف مختصر", "Short description")}
                  <textarea name="description" className={field} maxLength={1000} rows={2} />
                </label>
                <p className="font-normal">
                  {tx(
                    "هيظهر الكورس في ملفك العام مع مواعيدك المتاحة.", "Shown on your profile with your schedule.",
                  )}
                </p>
                {error && (
                  <p role="alert" className="text-rose-700">
                    {error}
                  </p>
                )}
                <button disabled={saving} className="justify-self-start rounded-xl bg-ink px-5 py-3 text-white">
                  {saving ? tx("جارٍ النشر…", "Publishing…") : tx("نشر الكورس", "Publish course")}
                </button>
              </form>
            )}
          </div>
        )}
        {loadingError ? (
          <button onClick={load}>
            {tx("تعذّر تحميل الكورسات. اضغط للمحاولة مجددًا.", "Unable to load courses. Press to retry.")}
          </button>
        ) : !rows ? (
          <p>{tx("جارٍ التحميل…", "Loading…")}</p>
        ) : !rows.length ? (
          <p className="text-sm leading-7 text-ink/70">
            {teaching
              ? tx(
                  "أضف كورس جماعي أو دروس فردية مجانية.",
                  "Create a group course or offer private lessons.",
                )
              : tx(
                  "اشترك في كورس جماعي من تبويب الكورسات الجماعية، أو احجز درسًا في كورس معلّم، وهيظهر هنا مع مواعيده.",
                  "Join a group or book a private course to see its schedule here.",
                )}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {rows.map((course) =>
              course.kind === "GROUP" ? (
                teaching ? (
                  <TeachingGroupCard
                    key={course.id}
                    course={course as unknown as TeachingGroupCourse}
                    onChange={load}
                  />
                ) : (
                  <LearningGroupCard
                    key={course.id}
                    course={course as unknown as LearningGroupCourse}
                    onChange={load}
                  />
                )
              ) : (
                <article key={course.id} className="min-w-0 break-words rounded-2xl bg-[#f6f7f9] p-5">
                  <p className="text-xs font-black text-ink/45">{tx("دروس فردية", "Private lessons")}</p>
                  <h3 className="text-lg font-black">{course.title}</h3>
                  {teaching ? (
                    <>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-ink/70">{course.description}</p>
                      <Roster lessons={course.bookings} />
                    </>
                  ) : (
                    <>
                      <p className="mt-1 font-bold text-teal">{course.tutor?.displayName}</p>
                      <Dates lessons={course.bookings} />
                      <Link
                        className="mt-3 inline-block text-sm font-bold text-teal"
                        href={"/student/book/" + course.tutorId + "?course=" + course.id + "#booking"}
                      >
                        {tx("حجز درس جديد في الكورس ←", "Book another lesson →")}
                      </Link>
                    </>
                  )}
                </article>
              ),
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

"use client";
import { useText } from "./ui";
import { localText } from "../lib/locale";

import { CourseChat } from "./course-chat";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiGet, apiMutate, ApiError, type ScheduleOverlap, formatDateTime } from "../lib/api";
import { Avatar, useAccount } from "./account";

export type GroupSession = { id: string; startsAt: string; endsAt: string };
export type GroupCourseBase = {
  id: string;
  title: string;
  description?: string;
  kind: "GROUP" | "PRIVATE";
  status: "OPEN" | "STARTED" | "CANCELLED";
  capacity: number | null;
  priceMinor: number | null;
  currency: string | null;
  startedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  sessions: GroupSession[];
};
type OpenGroupCourse = GroupCourseBase & {
  seatsTaken: number;
  tutor: { id: string; displayName: string; avatar: string | null; tutorProfile: { headline: string } | null };
};
type Seat = { id: string; createdAt: string; student: { id: string; displayName: string; avatar: string | null } };
export type TeachingGroupCourse = GroupCourseBase & { enrollments: Seat[] };
export type LearningGroupCourse = GroupCourseBase & {
  tutorId: string;
  tutor?: { displayName: string };
  enrollments: {
    status: "ACTIVE" | "CANCELLED";
    priceMinor: number;
    currency: string;
    refundedAt: string | null;
    cancellationReason: string | null;
  }[];
};

const field = "mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal";

/** The API speaks English; show its known messages in Arabic. */
const messages: Record<string, string> = {
  "Each session must last 30 to 240 whole minutes": localText(
    "مدة كل حصة لازم تكون من 30 إلى 240 دقيقة.",
    "Sessions must be 30 to 240 minutes.",
  ),
  "Sessions must start in the future": localText(
    "اختار ميعاد بعد الوقت الحالي لكل حصة.",
    "Choose a future time for each session.",
  ),
  "Sessions must not overlap": localText(
    "فيه حصص متداخلة مع بعضها. راجع المواعيد.",
    "Sessions overlap. Review times.",
  ),
  "Only approved tutors can publish group courses": localText(
    "لازم يتم اعتماد ملفك كمعلّم قبل نشر كورس جماعي.",
    "Your tutor profile needs approval before publishing.",
  ),
  "A session overlaps one of your lessons or another group course": localText(
    "فيه حصة متعارضة مع درس أو كورس جماعي عندك في نفس الوقت.",
    "A session conflicts with a lesson or group course.",
  ),
  "Tutors cannot enrol in their own course": localText(
    "لا يمكنك الاشتراك في كورسك.",
    "You cannot join your own course.",
  ),
  "This course is full or has already started": localText(
    "الكورس اكتمل أو بدأ بالفعل.",
    "Course full or started.",
  ),
  "This course was cancelled": localText("الكورس اتلغى.", "Course cancelled."),
  "Enrolment has closed": localText(
    "انتهى وقت الاشتراك.",
    "Enrollment has closed.",
  ),
  "Course not available": localText("الكورس غير متاح الآن.", "Course unavailable."),
  "You are already enrolled in this course": localText(
    "أنت مشترك في الكورس بالفعل.",
    "You already joined this course.",
  ),
  "This course is full": localText("الكورس اكتمل عدده.", "Course full."),
  "A session overlaps one of your lessons or courses": localText(
    "فيه حصة متعارضة مع درس أو كورس عندك في نفس الوقت.",
    "A session overlaps your schedule.",
  ),
  "You can only withdraw before the course starts": localText(
    "الانسحاب متاح قبل بداية الكورس فقط.",
    "Withdraw before the course starts.",
  ),
  "You are not enrolled in this course": localText("أنت غير مشترك في الكورس.", "You are not enrolled."),
  "Only an open course can be started": localText("الكورس بدأ أو اتلغى بالفعل.", "Course started or cancelled."),
  "The first session has ended": localText("أول حصة انتهت.", "First session ended."),
  "No students are enrolled yet": localText("لا يوجد طلاب مشتركين حتى الآن.", "No students enrolled yet."),
  "A course cannot be cancelled after its first session begins": localText(
    "لا يمكن إلغاء الكورس بعد بداية أول حصة.",
    "Cannot cancel after the first session starts.",
  ),
  "This course is already cancelled": localText("الكورس ملغي بالفعل.", "Already cancelled."),
};
export function groupError(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 429)
      return localText("محاولات كثيرة. انتظر دقيقة وحاول مجددًا.", "Too many attempts. Retry in a minute.");
    if (error.status === 401) return localText("سجّل الدخول أولًا.", "Sign in first.");
    return messages[error.message] ?? fallback;
  }
  return fallback;
}

const statusLabel = {
  OPEN: localText("مفتوح للاشتراك", "Open for enrollment"),
  STARTED: localText("بدأ", "Started"),
  CANCELLED: localText("ملغي", "Cancelled"),
} as const;
const statusStyle = {
  OPEN: "bg-teal/10 text-teal",
  STARTED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-rose-100 text-rose-700",
} as const;

export function StatusBadge({ status, label }: { status: GroupCourseBase["status"]; label?: string }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black ${statusStyle[status]}`}>
      {label ?? statusLabel[status]}
    </span>
  );
}

function minutes(s: GroupSession) {
  return Math.round((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60_000);
}

export function SessionList({ sessions }: { sessions: GroupSession[] }) {
  const tx = useText();
  return (
    <ol className="mt-3 grid max-h-52 gap-1.5 overflow-y-auto text-sm">
      {sessions.map((s, i) => (
        <li key={s.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-white px-3 py-2">
          <span>
            <b className="text-ink/45">
              {tx("حصة ", "sessions ")}
              {i + 1} ·
            </b>{" "}
            {formatDateTime(s.startsAt)}
          </span>
          <span className="text-ink/55">
            {minutes(s)}
            {tx(" دقيقة", " min")}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Seats({ taken, capacity }: { taken: number; capacity: number }) {
  const tx = useText();
  return (
    <div>
      <div className="flex justify-between text-xs font-bold text-ink/60">
        <span>{tx("المقاعد", "Seats")}</span>
        <span>
          {taken} / {capacity}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink/10">
        <div
          className="h-full rounded-full bg-teal"
          style={{ width: `${Math.min(100, (taken / capacity) * 100)}%` }}
        />
      </div>
    </div>
  );
}

/* ---------------------------------- Tutor ---------------------------------- */

type DraftSession = { key: number; at: string; minutes: number };
let draftKey = 0;
const newDraft = (): DraftSession => ({ key: ++draftKey, at: "", minutes: 60 });

export function GroupCourseForm({ onCreated }: { onCreated: () => void }) {
  const tx = useText();
  const [sessions, setSessions] = useState<DraftSession[]>(() => [newDraft()]);
  const [startNow, setStartNow] = useState(true);
  const [approved, setApproved] = useState<boolean>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiGet<{ stats: { currency: string | null; profileStatus: string | null } }>("/dashboard/summary?view=tutor")
      .then((d) => {
        setApproved(d.stats.profileStatus === "APPROVED");
      })
      .catch(() => setError(tx("تعذّر تحميل بيانات المعلم.", "Could not load tutor details.")));
  }, []);

  const update = (key: number, patch: Partial<DraftSession>) =>
    setSessions((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    const capacity = Number(data.get("capacity"));
    const parsed = startNow ? [{start: new Date(), minutes: sessions[0].minutes}] : sessions.map((s) => ({ start: new Date(s.at), minutes: s.minutes }));
    if (parsed.some((s) => Number.isNaN(s.start.getTime())))
      return setError(tx("حدّد تاريخ ووقت كل حصة.", "Set a date and time for each session."));
    if (!startNow && parsed.some((s) => s.start.getTime() <= Date.now()))
      return setError(tx("اختار ميعاد بعد الوقت الحالي لكل حصة.", "Choose a future time for each session."));
    parsed.sort((a, b) => a.start.getTime() - b.start.getTime());
    for (let i = 1; i < parsed.length; i++) {
      if (parsed[i - 1].start.getTime() + parsed[i - 1].minutes * 60_000 > parsed[i].start.getTime())
        return setError(tx("فيه حصص متداخلة مع بعضها. راجع المواعيد.", "Sessions overlap. Review times."));
    }
    setSaving(true);
    try {
      await apiMutate("/courses", "POST", {
        kind: "GROUP",
        title: String(data.get("title")).trim(),
        description: String(data.get("description") ?? ""),
        capacity,
        startNow,
        sessions: parsed.map((s) => ({
          startsAt: s.start.toISOString(),
          endsAt: new Date(s.start.getTime() + s.minutes * 60_000).toISOString(),
        })),
      });
      setSessions([newDraft()]);
      onCreated();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409 && !messages[e.message]
          ? tx("عندك كورس بنفس الاسم. اختر اسمًا آخر.", "You already have a course with this name.")
          : groupError(
              e,
              tx(
                "تعذّر نشر الكورس. راجع البيانات وحاول مجددًا.",
                "Could not publish. Review details and try again.",
              ),
            ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 text-sm font-bold">
      {approved === false && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-800">
          {tx(
            "ملفك لسه تحت المراجعة. تقدر تجهّز الكورس، لكن النشر متاح بعد اعتماد ملفك.",
            "Your profile is under review. Prepare your course now and publish once approved.",
          )}
        </p>
      )}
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
        {tx("وصف الكورس", "Course description")}
        <textarea
          name="description"
          className={field}
          maxLength={1000}
          rows={3}
          placeholder={tx(
            "هيتعلم الطلاب إيه، ومستوى الكورس، وأي تجهيزات مطلوبة.",
            "Learning outcomes, level and requirements.",
          )}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          {tx("عدد الطلاب (حتى ٢٩)", "Students (up to 29)")}
          <input
            className={field}
            name="capacity"
            type="number"
            min={2}
            max={29}
            step={1}
            defaultValue={29}
            required
          />
        </label>
        <p className="self-center font-bold text-teal">{tx("الاشتراك مجاني حاليًا", "Enrollment is currently free")}</p>
      </div>
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2">
          {tx("مواعيد الحصص ", "Session times ")}
          <span className="font-normal text-ink/55">{tx("(بتوقيت جهازك)", "(device time)")}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {[true, false].map((now) => (
            <button type="button" key={String(now)} aria-pressed={now === startNow}
              onClick={() => setStartNow(now)}
              className={now === startNow ? "rounded-xl bg-teal px-4 py-2 text-white" : "rounded-xl border border-teal px-4 py-2 text-teal"}>
              {now ? tx("ابدأ الآن", "Start now") : tx("حدد موعدًا", "Schedule for later")}
            </button>
          ))}
        </div>
        {(startNow ? sessions.slice(0, 1) : sessions).map((s, i) => (
          <div key={s.key} className="session-fields flex flex-wrap items-center gap-2 rounded-xl bg-white p-2">
            <span className="w-14 text-ink/50">
              {tx("حصة ", "sessions ")}
              {i + 1}
            </span>
            {!startNow && <input
              aria-label={`${tx("موعد الحصة ", "Session time ")}${i + 1}`}
              type="datetime-local"
              required
              value={s.at}
              onChange={(e) => update(s.key, { at: e.target.value })}
              className="min-w-0 flex-1 rounded-lg border border-ink/15 p-2 font-normal"
            />}
            <select
              aria-label={`${tx("مدة الحصة ", "Session length ")}${i + 1}`}
              value={s.minutes}
              onChange={(e) => update(s.key, { minutes: Number(e.target.value) })}
              className="rounded-lg border border-ink/15 p-2 font-normal"
            >
              {[30, 45, 60, 90, 120, 180, 240].map((m) => (
                <option key={m} value={m}>
                  {m}
                  {tx(" دقيقة", " min")}
                </option>
              ))}
            </select>
            {!startNow && <button
              type="button"
              disabled={sessions.length === 1}
              onClick={() => setSessions((rows) => rows.filter((r) => r.key !== s.key))}
              aria-label={`${tx("حذف الحصة ", "Remove session ")}${i + 1}`}
              className="rounded-lg px-3 py-2 text-rose-700 disabled:opacity-30"
            >
              ✕
            </button>}
          </div>
        ))}
        {!startNow && <button
          type="button"
          disabled={sessions.length >= 60}
          onClick={() => setSessions((rows) => [...rows, newDraft()])}
          className="justify-self-start rounded-xl border border-dashed border-teal px-4 py-2 text-teal"
        >
          {tx("＋ إضافة حصة", "＋ Add session")}
        </button>}
      </fieldset>
      <p className="font-normal leading-7 text-ink/70">
        {tx(
          "انشر الكورس، وبعد انضمام أول طالب اضغط «ابدأ بالعدد الحالي» قبل نهاية أول حصة. الفصل يسع ٣٠ شخصًا شامل المعلم.",
          "Publish, then start with the current group before the first session ends. Video supports 30 people including the tutor.",
        )}
      </p>
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
      <button disabled={saving} className="justify-self-start rounded-xl bg-ink px-5 py-3 text-white">
        {saving ? tx("جارٍ النشر…", "Publishing…") : startNow ? tx("افتح الكورس الآن", "Open course now") : tx("نشر الكورس الجماعي", "Publish group course")}
      </button>
    </form>
  );
}

export function TeachingGroupCard({ course, onChange }: { course: TeachingGroupCourse; onChange: () => void }) {
  const tx = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const taken = course.enrollments.length;
  const first = course.sessions[0];
  const canManage = first && Date.parse(course.status === "OPEN" ? first.endsAt : first.startsAt) > Date.now();

  async function act(action: "start" | "cancel") {
    const question =
      action === "start"
        ? `${tx("هتبدأ الكورس بـ ", "Start with ")}${taken}${tx(" طالب بدل ", " students instead of ")}${course.capacity}${tx("؟ يقدر طلاب تانيين ينضموا لحد نهاية أول حصة لو فيه أماكن.", "? Students can join until the first session ends if seats remain.")}`
        : tx(
            "متأكد من إلغاء الكورس؟", "Cancel this course?",
          );
    if (!window.confirm(question)) return;
    setBusy(true);
    setError("");
    try {
      await apiMutate(`/courses/${course.id}/${action}`, "PATCH");
      onChange();
    } catch (e) {
      setError(groupError(e, tx("تعذّر تنفيذ العملية. حاول مجددًا.", "Action failed. Try again.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="min-w-0 break-words rounded-2xl bg-[#f6f7f9] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-black text-coral">{tx("كورس جماعي", "Group course")}</p>
          <h3 className="text-lg font-black">{course.title}</h3>
        </div>
        <StatusBadge status={course.status} />
      </div>
      {course.description && <p className="mt-1 whitespace-pre-wrap text-sm text-ink/70">{course.description}</p>}
      <p className="mt-3 text-sm font-bold">
        {tx("مجاني", "Free")}
        {tx(" للطالب · ", " per student · ")}
        {course.sessions.length}
        {tx(" حصة", " sessions")}
      </p>
      <div className="mt-3">
        <Seats taken={taken} capacity={course.capacity ?? 0} />
      </div>
      {course.status === "CANCELLED" && course.cancellationReason && (
        <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {tx("سبب الإلغاء: ", "Cancellation reason ")}
          {course.cancellationReason}
        </p>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-bold text-teal">
          {tx("مواعيد الحصص", "Session times")}
        </summary>
        <SessionList sessions={course.sessions} />
      </details>
      <div className="mt-4">
        <h4 className="mb-2 text-sm font-bold text-teal">
          {tx("الطلاب المشتركون (", "Enrolled students (")}
          {taken})
        </h4>
        {taken ? (
          <ul className="grid gap-2">
            {course.enrollments.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm">
                <Avatar user={e.student} size="h-8 w-8" />
                <span className="font-bold">{e.student.displayName}</span>
                <span className="ms-auto text-xs text-ink/50">
                  {tx("اشترك ", "enrolled ")}
                  {formatDateTime(e.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink/60">
            {course.status === "CANCELLED"
              ? tx("تم إلغاء الكورس.", "Course cancelled.")
              : tx("لا يوجد طلاب مشتركين حتى الآن.", "No students enrolled yet.")}
          </p>
        )}
      </div>
      {course.status==="STARTED" && course.enrollments.length>0 && <LiveButton id={course.id}/>}
      {course.status !== "CANCELLED" && <CourseChat id={course.id} title={course.title} />}
      {canManage && course.status !== "CANCELLED" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {course.status === "OPEN" && (
            <button
              disabled={busy || !taken}
              onClick={() => act("start")}
              className="rounded-xl bg-teal px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              {tx("ابدأ بالعدد الحالي", "Start with current group")}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => act("cancel")}
            className="rounded-xl border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700"
          >
            {tx("إلغاء الكورس", "Cancel course")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
    </article>
  );
}

/* --------------------------------- Student --------------------------------- */

export function LearningGroupCard({ course, onChange }: { course: LearningGroupCourse; onChange: () => void }) {
  const tx = useText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const seat = course.enrollments[0];
  const withdrawn = seat?.status === "CANCELLED";
  const label =
    course.status === "CANCELLED"
      ? tx("الكورس اتلغى", "Course cancelled")
      : withdrawn
        ? tx("انسحبت من الكورس", "You withdrew")
        : course.status === "STARTED"
          ? tx("الكورس بدأ", "Course started")
          : tx("في انتظار اكتمال المجموعة", "Waiting for more students");

  async function withdraw() {
    if (!window.confirm(tx("متأكد من الانسحاب من الكورس؟", "Withdraw from this course?")))
      return;
    setBusy(true);
    setError("");
    try {
      await apiMutate(`/courses/${course.id}/withdraw`, "POST");
      onChange();
    } catch (e) {
      setError(groupError(e, tx("تعذّر الانسحاب. حاول مجددًا.", "Withdrawal failed. Try again.")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="min-w-0 break-words rounded-2xl bg-[#f6f7f9] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-black text-coral">{tx("كورس جماعي", "Group course")}</p>
          <h3 className="text-lg font-black">{course.title}</h3>
        </div>
        {withdrawn && course.status !== "CANCELLED" ? (
          <StatusBadge status="CANCELLED" label={tx("انسحبت", "Withdrawn")} />
        ) : (
          <StatusBadge status={course.status} />
        )}
      </div>
      <p className="mt-1 font-bold text-teal">{course.tutor?.displayName}</p>
      <p className="mt-2 text-sm font-bold">{label}</p>
      {course.status === "CANCELLED" && course.cancellationReason && (
        <p className="mt-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          {tx("سبب الإلغاء: ", "Cancellation reason ")}
          {course.cancellationReason}
        </p>
      )}
      <SessionList sessions={course.sessions} />
      {course.status==="STARTED" && seat?.status==="ACTIVE" && <LiveButton id={course.id}/>}
      {course.status !== "CANCELLED" && seat?.status === "ACTIVE" && <CourseChat id={course.id} title={course.title} />}
      {course.status === "OPEN" && !withdrawn && (
        <button
          disabled={busy}
          onClick={withdraw}
          className="mt-3 rounded-xl border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700"
        >
          {tx("انسحاب", "Withdraw")}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
          {error}
        </p>
      )}
    </article>
  );
}

/* ------------------------------ Open courses ------------------------------ */

/**
 * Open group courses. "public" is the home page: guests are sent to log in and signed-in users into
 * their dashboard; "student" lives inside the student dashboard and enrols in place.
 */
export function OpenGroupCourses({ mode, initial }: { mode: "public" | "student"; initial?: OpenGroupCourse[] }) {
  const tx = useText();
  const { account } = useAccount();
  const isStudent = !!account?.roles.includes("STUDENT");
  const [rows, setRows] = useState<OpenGroupCourse[] | undefined>(initial);
  const [failed, setFailed] = useState(false);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState<{ id: string; text: string; conflicts?: ScheduleOverlap[] }>();

  const load = useCallback(async () => {
    try {
      setRows(await apiGet<OpenGroupCourse[]>("/courses/group"));
      setFailed(false);
      if (isStudent || mode === "student") {
        const learning = await apiGet<LearningGroupCourse[]>("/courses/learning");
        setMine(
          new Set(
            learning.filter((c) => c.kind === "GROUP" && c.enrollments[0]?.status === "ACTIVE").map((c) => c.id),
          ),
        );
      }
    } catch {
      setFailed(true);
    }
  }, [mode, isStudent]);
  useEffect(() => {
    if (!initial || isStudent) void load();
  }, [load, initial, isStudent]);

  async function enroll(course: OpenGroupCourse, acceptOverlap = false) {
    setBusy(course.id);
    setNotice(undefined);
    try {
      await apiMutate(`/courses/${course.id}/enroll`, "POST", { acceptOverlap });
      window.location.assign("/student/courses?course=" + encodeURIComponent(course.id));
    } catch (e) {
      setNotice({
        id: course.id,
        conflicts: e instanceof ApiError ? e.conflicts : undefined,
        text: groupError(e, tx("تعذّر الاشتراك. حاول مجددًا.", "Could not enroll. Try again.")),
      });
    } finally {
      setBusy(undefined);
    }
  }

  if (failed)
    return (
      <button onClick={load} className="text-sm font-bold text-teal">
        {tx("تعذّر تحميل الكورسات الجماعية. اضغط للمحاولة مجددًا.", "Unable to load groups. Press to retry.")}
      </button>
    );
  if (!rows) return <p className="text-sm">{tx("جارٍ التحميل…", "Loading…")}</p>;
  if (!rows.length)
    return mode === "student" ? (
      <>
        <p className="text-sm leading-7 text-ink/70">
          {tx(
            "لا توجد كورسات جماعية مفتوحة الآن. ارجع قريبًا، أو احجز درسًا فرديًا.",
            "No open groups. Check back soon or book a private lesson.",
          )}
        </p>
      </>
    ) : null;


  return (
    <>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((course) => {
          const full = course.seatsTaken >= (course.capacity ?? 0);
          const joined = mine.has(course.id);
          const conflicts = notice?.id === course.id ? notice.conflicts : undefined;
          const first = course.sessions[0];
          return (
            <article
              key={course.id}
              className="flex min-w-0 flex-col break-words rounded-3xl bg-white p-5 shadow-sm ring-1 ring-ink/5"
            >
              <div className="flex items-center gap-3">
                <Avatar user={course.tutor} size="h-11 w-11" />
                <div className="min-w-0">
                  <p className="font-black">{course.tutor.displayName}</p>
                  <p className="truncate text-xs text-ink/50">{course.tutor.tutorProfile?.headline}</p>
                </div>
              </div>
              <h3 className="mt-4 text-xl font-black">{course.title}</h3>
              {course.description && (
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-ink/60">
                  {course.description}
                </p>
              )}
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-sand p-3">
                  <dt className="text-xs text-ink/50">{tx("الاشتراك", "Enrollment")}</dt>
                  <dd className="font-black">{tx("مجاني", "Free")}</dd>
                </div>
                <div className="rounded-xl bg-sand p-3">
                  <dt className="text-xs text-ink/50">{tx("الحصص", "Sessions")}</dt>
                  <dd className="font-black">
                    {course.sessions.length}
                    {tx(" حصة", " sessions")}
                  </dd>
                </div>
                <div className="col-span-2 rounded-xl bg-sand p-3">
                  <dt className="text-xs text-ink/50">{tx("أول حصة", "First session")}</dt>
                  <dd className="font-black">{formatDateTime(first.startsAt)}</dd>
                </div>
              </dl>
              <div className="mt-4">
                <Seats taken={course.seatsTaken} capacity={course.capacity ?? 0} />
              </div>
              {mode === "student" && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-bold text-teal">
                    {tx("كل المواعيد", "All times")}
                  </summary>
                  <SessionList sessions={course.sessions} />
                </details>
              )}
              <div className="mt-auto pt-5">
                {mode === "public" && !isStudent ? (
                  <Link
                    href={
                      !account
                        ? "/login?next=groups"
                        : isStudent
                          ? "/student/groups"
                          : "/" + (account.roles.includes("TUTOR") ? "tutor/courses" : "admin")
                    }
                    className="block rounded-xl bg-ink px-4 py-3 text-center text-sm font-black text-white"
                  >
                    {!account
                      ? tx("سجّل دخولك للاشتراك", "Sign in to join")
                      : isStudent
                        ? tx("اشترك من لوحتك ←", "Join from dashboard →")
                        : tx("عرض في لوحتك ←", "View in dashboard →")}
                  </Link>
                ) : joined ? (
                  <p className="rounded-xl bg-emerald-50 px-4 py-3 text-center text-sm font-black text-emerald-800">
                    {tx("أنت مشترك ✓ · ", "Enrolled ✓ · ")}
                    <Link href="/student/courses" className="underline">
                      {tx("كورساتي", "My courses")}
                    </Link>
                  </p>
                ) : conflicts?.length ? (
                  <div role="alert" className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
                    <p className="font-bold">{tx("عندك موعد في نفس الوقت", "Your schedule overlaps")}</p>
                    <ul className="max-h-44 space-y-2 overflow-auto">
                      {conflicts.map((item, index) => (
                        <li key={index}>
                          <strong>{item.kind === "group" ? tx("كورس جماعي", "Group course") : tx("درس فردي", "Private lesson")}</strong>
                          {item.title && <span dir="auto"> · {item.title}</span>}
                          <p>{formatDateTime(item.startsAt)} {tx("إلى", "to")} {formatDateTime(item.endsAt)}</p>
                        </li>
                      ))}
                    </ul>
                    <p>{tx("تقدر تشترك من غير ما تلغي موعدك التاني.", "Joining will keep your existing schedule.")}</p>
                    <button type="button" disabled={!!busy || full} onClick={() => enroll(course, true)}
                      className="w-full rounded-xl bg-teal px-3 py-3 font-bold text-white disabled:opacity-50">
                      {tx("اشترك رغم التعارض", "Join anyway")}
                    </button>
                    <button type="button" onClick={() => setNotice(undefined)} className="w-full py-1 font-bold">
                      {tx("رجوع", "Back")}
                    </button>
                  </div>
                ) : (
                  <button
                    disabled={full || !!busy}
                    onClick={() => enroll(course)}
                    className="w-full rounded-xl bg-coral px-4 py-3 text-sm font-black text-white disabled:opacity-40"
                  >
                    {full
                      ? tx("اكتمل العدد", "Full")
                      : busy === course.id
                        ? tx("جارٍ الاشتراك…", "Enrolling…")
                        : tx("اشترك مجانًا", "Join free")}
                  </button>
                )}
                {notice?.id === course.id && !conflicts?.length && (
                  <p role="alert" className="mt-2 text-sm font-bold text-rose-700">
                    {notice.text}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

/** Keep the navigation target available while the courses load. */
export function GroupCoursesSection() {
  const tx = useText();
  const [rows, setRows] = useState<OpenGroupCourse[] | null>();
  useEffect(() => {
    apiGet<OpenGroupCourse[]>("/courses/group")
      .then(setRows)
      .catch(() => setRows(null));
  }, []);
  if (!rows?.length)
    return (
      <section id="groups" className="mx-auto max-w-[1280px] scroll-mt-20 px-5 py-8 sm:px-8">
        <h2 className="text-2xl font-black">{tx("الكورسات الجماعية", "Group courses")}</h2>
        <p className="mt-2 text-ink/70">
          {rows === undefined
            ? tx("جارٍ تحميل الكورسات…", "Loading courses…")
            : rows === null
              ? tx("تعذّر تحميل الكورسات. حاول مرة أخرى.", "Unable to load courses. Try again.")
              : tx("لا توجد مجموعات متاحة للاشتراك حاليًا.", "No groups open for enrollment right now.")}
        </p>
      </section>
    );
  return (
    <section id="groups" className="scroll-mt-20 bg-sand py-20">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <p className="text-sm font-black text-coral">{tx("تعلّم مع مجموعة", "Learn together")}</p>
        <h2 className="mt-2 text-3xl font-black sm:text-4xl">
          {tx("كورسات جماعية تبدأ قريبًا", "Upcoming group courses")}
        </h2>
        <p className="mt-3 max-w-2xl leading-7 text-ink/60">
          {tx(
            "اشترك مجانًا. يبدأ الكورس عند اكتمال العدد أو لما يبدأه المعلم.",
        "Join for free. The course starts when full or when the tutor starts it.",
          )}
        </p>
        <div className="mt-10">
          <OpenGroupCourses mode="public" initial={rows} />
        </div>
      </div>
    </section>
  );
}

function LiveButton({id}:{id:string}) {
  const [available,setAvailable]=useState(false);
  useEffect(()=>{void apiGet("/lessons/course/"+id+"/live").then(()=>setAvailable(true)).catch(()=>setAvailable(false));},[id]);
  return available?<Link href={"/live/"+id} className="mt-4 inline-block rounded-xl bg-teal px-5 py-3 font-bold text-white">دخول فصل الفيديو</Link>:null;
}

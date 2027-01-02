"use client";
import { Fragment, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { apiGet, apiMutate, ApiError } from "../lib/api";
import { zoneName, zoneOptions } from "../lib/regions";
import { Panel } from "./dashboard-shell";
import { Notice, Skeleton, useText } from "./ui";

type Rule = { dayOfWeek: number; startMinute: number; endMinute: number };
type TimeOff = { id: string; startsAt: string; endsAt: string };
type Settings = {
  headline: string;
  timeZone: string;
  rules: Rule[];
  timeOff: TimeOff[];
};
type Result = { ok: boolean; text: string } | null;

const field = "mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal focus:outline-teal";
const button = "rounded-xl bg-ink px-5 py-3 font-bold text-white disabled:opacity-50";
// Saturday first, the usual start of the week in the region.
const week = [6, 0, 1, 2, 3, 4, 5];
const label = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
const halfHours = Array.from({ length: 49 }, (_, i) => i * 30);

export function TutorSettings() {
  const tx = useText();
  const [data, setData] = useState<Settings | null>();
  const load = useCallback(() => {
    setData(undefined);
    apiGet<Settings>("/tutor-settings")
      .then(setData)
      .catch(() => setData(null));
  }, []);
  useEffect(load, [load]);
  if (data === undefined) return <Skeleton />;
  if (!data)
    return (
      <Notice error>
        {tx("تعذّر تحميل الإعدادات. ", "Could not load your settings. ")}
        <button onClick={load}>{tx("إعادة المحاولة", "Retry")}</button>
      </Notice>
    );
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
      <WeeklyHours initial={data} />
      <div className="grid min-w-0 gap-6">
        <Headline initial={data} />
        <DaysOff initial={data} />
      </div>
    </div>
  );
}

function useSave() {
  const tx = useText();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);
  async function save(work: () => Promise<string>) {
    setBusy(true);
    setResult(null);
    try {
      setResult({ ok: true, text: await work() });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setResult({
        ok: false,
        text:
          status === 401
            ? tx("انتهت الجلسة. سجّل الدخول مجددًا.", "Session expired. Sign in again.")
            : status === 400
              ? tx("راجع البيانات المدخلة.", "Check the values you entered.")
              : tx("تعذّر الحفظ. حاول مجددًا.", "Could not save. Try again."),
      });
    } finally {
      setBusy(false);
    }
  }
  const status = result && (
    <p role={result.ok ? "status" : "alert"} className={"font-bold " + (result.ok ? "text-teal" : "text-rose-700")}>
      {result.text}
    </p>
  );
  return { busy, save, status, setResult };
}

function WeeklyHours({ initial }: { initial: Settings }) {
  const tx = useText();
  const [zone, setZone] = useState(initial.timeZone);
  const [rules, setRules] = useState(initial.rules);
  const { busy, save, status, setResult } = useSave();
  const names = [
    tx("الأحد", "Sunday"),
    tx("الاثنين", "Monday"),
    tx("الثلاثاء", "Tuesday"),
    tx("الأربعاء", "Wednesday"),
    tx("الخميس", "Thursday"),
    tx("الجمعة", "Friday"),
    tx("السبت", "Saturday"),
  ];
  const edit = (next: Rule[]) => {
    setRules(next);
    setResult(null);
  };
  const change = (index: number, patch: Partial<Rule>) =>
    edit(
      rules.map((rule, i) => {
        if (i !== index) return rule;
        const next = { ...rule, ...patch };
        // Moving the start past the end pushes the end along instead of leaving an invalid period.
        if (next.endMinute <= next.startMinute) next.endMinute = Math.min(1440, next.startMinute + 60);
        return next;
      }),
    );
  function add(dayOfWeek: number) {
    const last = Math.max(0, ...rules.filter((r) => r.dayOfWeek === dayOfWeek).map((r) => r.endMinute));
    const startMinute = last ? Math.min(last + 60, 1380) : 960;
    edit([...rules, { dayOfWeek, startMinute, endMinute: Math.min(startMinute + 120, 1440) }]);
  }
  // Older hours may not fall on a half hour. Keep them selectable.
  const options = (value: number, from: number, to: number) =>
    Array.from(new Set([...halfHours, value]))
      .filter((m) => m >= from && m <= to)
      .sort((a, b) => a - b)
      .map((m) => (
        <option key={m} value={m}>
          {label(m)}
        </option>
      ));
  const select = "min-w-0 rounded-xl border border-ink/15 bg-white p-2 font-bold";
  return (
    <Panel title={tx("ساعات العمل الأسبوعية", "Weekly hours")}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        <label className="font-bold">
          {tx("المنطقة الزمنية", "Time zone")}
          <select
            className={field}
            value={zone}
            onChange={(e) => {
              setZone(e.target.value);
              setResult(null);
            }}
          >
            {zoneOptions(initial.timeZone).map((z) => (
              <option key={z} value={z}>
                {zoneName(z)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm leading-6 text-ink/70">
          {tx(
            "الساعات تحت بتوقيت " + zoneName(zone) + "، وكل طالب بيشوفها بتوقيته.",
            "Hours below are in " + zoneName(zone) + " time. Each student sees them in their own.",
          )}
        </p>
        <WeekGrid rules={rules} names={names} onChange={edit} />
        <details>
          <summary className="cursor-pointer font-bold text-teal">{tx("تعديل بالأوقات الدقيقة", "Edit exact times")}</summary>
        <ul className="divide-y divide-ink/10">
          {week.map((day) => {
            const periods = rules
              .map((rule, index) => ({ rule, index }))
              .filter(({ rule }) => rule.dayOfWeek === day);
            return (
              <li key={day} className="grid gap-3 py-4 sm:grid-cols-[7rem_1fr]">
                <strong className="pt-2">{names[day]}</strong>
                <div className="grid justify-items-start gap-2">
                  {!periods.length && <span className="pt-2 text-ink/60">{tx("غير متاح", "Unavailable")}</span>}
                  {periods.map(({ rule, index }) => (
                    <div key={index} className="flex flex-wrap items-center gap-2" dir="ltr">
                      <select
                        className={select}
                        aria-label={names[day] + " · " + tx("من", "From")}
                        value={rule.startMinute}
                        onChange={(e) => change(index, { startMinute: Number(e.target.value) })}
                      >
                        {options(rule.startMinute, 0, 1410)}
                      </select>
                      –
                      <select
                        className={select}
                        aria-label={names[day] + " · " + tx("إلى", "To")}
                        value={rule.endMinute}
                        onChange={(e) => change(index, { endMinute: Number(e.target.value) })}
                      >
                        {options(rule.endMinute, rule.startMinute + 30, 1440)}
                      </select>
                      <button
                        type="button"
                        className="grid h-10 w-10 place-items-center rounded-xl text-rose-700 hover:bg-rose-50"
                        aria-label={tx("حذف الفترة", "Remove period") + " · " + names[day]}
                        onClick={() => edit(rules.filter((_, i) => i !== index))}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="flex min-h-10 items-center gap-1 font-bold text-teal"
                    aria-label={tx("إضافة فترة", "Add period") + " · " + names[day]}
                    onClick={() => add(day)}
                  >
                    <Plus size={18} />
                    {tx("إضافة فترة", "Add period")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        </details>
        {!rules.length && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
            {tx("من غير أي ساعات عمل، الطلاب مش هيقدروا يحجزوا معاك.", "Without any hours, students cannot book you.")}
          </p>
        )}
        <p className="text-sm leading-6 text-ink/70">
          {tx("الدروس المحجوزة بالفعل بتفضل في مواعيدها.", "Lessons already booked keep their times.")}
        </p>
        {status}
        <button
          type="button"
          className={button}
          onClick={() =>
            save(async () => {
              const saved = await apiMutate<{ rules: Rule[] }>("/tutor-settings/schedule", "PUT", {
                timeZone: zone,
                rules,
              });
              setRules(saved.rules);
              return tx("تم حفظ ساعات العمل.", "Weekly hours saved.");
            })
          }
        >
          {busy ? tx("جارٍ الحفظ…", "Saving…") : tx("حفظ ساعات العمل", "Save weekly hours")}
        </button>
      </fieldset>
    </Panel>
  );
}

/** Adds or removes [from, to) on one day, joining periods that touch. */
function paintPeriod(rules: Rule[], dayOfWeek: number, from: number, to: number, add: boolean) {
  const others = rules.filter((rule) => rule.dayOfWeek !== dayOfWeek);
  const day = rules.filter((rule) => rule.dayOfWeek === dayOfWeek).sort((a, b) => a.startMinute - b.startMinute);
  if (!add)
    return [...others, ...day.flatMap((rule) => [
      { dayOfWeek, startMinute: rule.startMinute, endMinute: Math.min(rule.endMinute, from) }, { dayOfWeek, startMinute: Math.max(rule.startMinute, to), endMinute: rule.endMinute },
    ].filter((part) => part.endMinute - part.startMinute >= 30))];
  const merged = { dayOfWeek, startMinute: from, endMinute: to };
  const apart = day.filter((rule) => {
    if (rule.endMinute < merged.startMinute || rule.startMinute > merged.endMinute) return true;
    merged.startMinute = Math.min(merged.startMinute, rule.startMinute);
    merged.endMinute = Math.max(merged.endMinute, rule.endMinute);
    return false;
  });
  return [...others, ...apart, merged];
}

/** Drag with a mouse or pen, or tap each half hour on a phone. Exact times are edited in the list below it. */
function WeekGrid({ rules, names, onChange }: { rules: Rule[]; names: string[]; onChange: (rules: Rule[]) => void }) {
  const tx = useText();
  const [drag, setDrag] = useState<{ day: number; from: number; to: number; add: boolean } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 16 * 26); }, []);
  const covered = (day: number, minute: number) => rules.some((rule) => rule.dayOfWeek === day && rule.startMinute <= minute && rule.endMinute >= minute + 30);
  const selected = (day: number, minute: number) => !!drag && drag.day === day && minute >= Math.min(drag.from, drag.to) && minute <= Math.max(drag.from, drag.to);
  const cell = (event: { clientX: number; clientY: number }) => (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.dataset;
  return (
    <div>
      <p className="mb-2 text-sm text-ink/70">{tx("اسحب على الخانات لتحديد أوقات تفرغك، أو اضغط خانة لتغييرها.", "Drag across the cells to mark when you are free, or tap one to change it.")}</p>
      <div ref={scroller} className="week-grid" aria-hidden="true"
        onPointerDown={(event) => {
          const data = cell(event);
          if (event.button !== 0 || data?.minute === undefined) return;
          const day = Number(data.day), minute = Number(data.minute);
          const add = !covered(day, minute);
          // A finger must still be able to scroll, so touch changes one cell per tap.
          if (event.pointerType === "touch") return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({ day, from: minute, to: minute, add });
        }}
        onPointerMove={(event) => {
          const minute = drag && cell(event)?.minute;
          if (drag && minute !== undefined && minute !== null && Number(minute) !== drag.to) setDrag({ ...drag, to: Number(minute) });
        }}
        onPointerUp={() => {
          if (!drag) return;
          onChange(paintPeriod(rules, drag.day, Math.min(drag.from, drag.to), Math.max(drag.from, drag.to) + 30, drag.add));
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onClick={(event) => {
          if ((event.nativeEvent as unknown as PointerEvent).pointerType !== "touch") return;
          const data = (event.target as HTMLElement).dataset;
          if (data.minute === undefined) return;
          const day = Number(data.day), minute = Number(data.minute);
          onChange(paintPeriod(rules, day, minute, minute + 30, !covered(day, minute)));
        }}
      >
        <span className="head" />
        {week.map((day) => <b key={day} className="head">{names[day]}</b>)}
        {halfHours.slice(0, 48).map((minute) => (
          <Fragment key={minute}>
            <span className="hour" dir="ltr">{minute % 60 ? "" : label(minute)}</span>
            {week.map((day) => <i key={day} data-day={day} data-minute={minute} className={(selected(day, minute) ? drag!.add : covered(day, minute)) ? "on" : ""} />)}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Headline({ initial }: { initial: Settings }) {
  const tx = useText();
  const { busy, save, status } = useSave();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void save(async () => {
      await apiMutate("/tutor-settings", "PATCH", {
        headline: String(form.get("headline")).trim(),
      });
      return tx("تم حفظ العنوان.", "Headline saved.");
    });
  }
  return (
    <Panel title={tx("عنوان الملف", "Profile headline")}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 font-bold">
          <label>
            {tx("عنوان ملفك", "Profile headline")}
            <input className={field} name="headline" defaultValue={initial.headline} required minLength={5} maxLength={180} />
          </label>
          {status}
          <button className={button}>{tx("حفظ العنوان", "Save headline")}</button>
        </fieldset>
      </form>
    </Panel>
  );
}

function DaysOff({ initial }: { initial: Settings }) {
  const tx = useText();
  const [rows, setRows] = useState(initial.timeOff);
  const [from, setFrom] = useState("");
  const { busy, save, status } = useSave();
  const day = new Intl.DateTimeFormat(tx("ar-EG-u-nu-latn", "en-GB"), {
    dateStyle: "medium",
    timeZone: initial.timeZone,
  });
  function range(row: TimeOff) {
    const first = day.format(new Date(row.startsAt));
    const last = day.format(new Date(Date.parse(row.endsAt) - 1));
    return first === last ? first : first + " – " + last;
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    void save(async () => {
      const row = await apiMutate<TimeOff & { bookedLessons: number }>("/tutor-settings/time-off", "POST", {
        from: form.get("from"),
        to: form.get("to"),
      });
      setRows((old) => [...old, row].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
      target.reset();
      setFrom("");
      return row.bookedLessons
        ? tx(
            "تمت إضافة الإجازة. انتبه: عدد الدروس المحجوزة في الفترة دي " +
              row.bookedLessons +
              "، ولسه قائمة. ألغيها من صفحة الحجوزات لو مش هتقدر تحضر.",
            "Time off added. Note: " +
              row.bookedLessons +
              " lesson(s) are still booked in this period. Cancel them from Bookings if you cannot attend.",
          )
        : tx("تمت إضافة الإجازة.", "Time off added.");
    });
  }
  return (
    <Panel title={tx("الإجازات", "Days off")}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 font-bold">
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              {tx("من يوم", "From")}
              <input className={field} type="date" name="from" required value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label>
              {tx("إلى يوم (ضمنًا)", "To (included)")}
              <input className={field} type="date" name="to" required min={from || undefined} />
            </label>
          </div>
          {status}
          <button className={button}>{tx("إضافة إجازة", "Add time off")}</button>
        </fieldset>
      </form>
      <ul className="mt-5 grid gap-2">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 rounded-xl bg-sand p-3 font-bold">
            {range(row)}
            <button
              disabled={busy}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-rose-700"
              aria-label={tx("حذف الإجازة ", "Remove time off ") + range(row)}
              onClick={() =>
                save(async () => {
                  await apiMutate("/tutor-settings/time-off/" + row.id, "DELETE");
                  setRows((old) => old.filter((r) => r.id !== row.id));
                  return tx("تم حذف الإجازة.", "Time off removed.");
                })
              }
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
        {!rows.length && <li className="text-ink/60">{tx("لا توجد إجازات قادمة.", "No upcoming days off.")}</li>}
      </ul>
    </Panel>
  );
}

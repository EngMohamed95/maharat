"use client";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { apiMutate, formatDateTime } from "../lib/api";
import { apiUpload, fileUrl, useLoad } from "../lib/platform";
import { Avatar } from "./account";
import { Panel } from "./dashboard-shell";
import { Badge, danger, Empty, field, Loaded, primary, quiet, Row, rows, size, useAction } from "./platform-ui";
import { useText } from "./ui";

export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.mp3,.txt";
type Person = { id: string; displayName: string; avatar: string | null };
type StudentRow = Person & { completed: number; next: string | null; packageLessons: number; courses: string[] };
export type SharedFile = { id: string; name: string; size: number; createdAt: string };
type LibraryFile = SharedFile & { student: Person | null };
export type Assignment = {
  id: string; title: string; instructions: string; dueAt: string | null; answer: string | null; answerFileId: string | null;
  submittedAt: string | null; grade: number | null; feedback: string | null; createdAt: string;
};
type StudentRecord = {
  student: Person & { createdAt: string };
  lessons: { id: string; startsAt: string; endsAt: string; status: string; type: string; priceMinor: number; lessonSession: { tutorNotes: string | null } | null }[];
  notes: { id: string; body: string; createdAt: string }[];
  assignments: Assignment[]; files: SharedFile[];
  packages: { id: string; lessonsLeft: number; lessonsTotal: number; minutes: number }[];
};

export function Students() {
  const tx = useText();
  const students = useLoad<StudentRow[]>("/students");
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
      <Panel title={tx("الطلاب", "Students")} hint={students.data ? String(students.data.length) : undefined}>
        <Loaded data={students.data} reload={students.reload}>
          {(list) => list.length ? (
            <ul className={rows}>
              {list.map((row) => (
                <Row key={row.id}>
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar user={row} size="h-12 w-12 text-xl" />
                    <div className="min-w-0">
                      <strong><bdi>{row.displayName}</bdi></strong>
                      <p className="text-sm text-ink/60">
                        {row.completed} {tx("درس مكتمل", "completed")}
                        {row.packageLessons > 0 && ` · ${row.packageLessons} ${tx("متبقٍ في الباقات", "left in packages")}`}
                        {row.next && ` · ${tx("القادم ", "next ")}${formatDateTime(row.next)}`}
                      </p>
                      {row.courses.length > 0 && <p className="text-sm text-teal">{row.courses.join(" · ")}</p>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link className={quiet} href={"/tutor/messages?with=" + row.id}>{tx("رسالة", "Message")}</Link>
                    <Link className={quiet} href={"/tutor/students/" + row.id}>{tx("السجل", "Record")}</Link>
                  </div>
                </Row>
              ))}
            </ul>
          ) : <Empty>{tx("هيظهر هنا كل طالب يحجز معك.", "Students who book you will appear here.")}</Empty>}
        </Loaded>
      </Panel>
      <Library students={students.data ?? []} />
    </div>
  );
}

function Library({ students }: { students: StudentRow[] }) {
  const tx = useText();
  const { data, reload } = useLoad<LibraryFile[]>("/files");
  return (
    <Panel title={tx("مكتبة الملفات", "File library")}>
      <UploadForm students={students} onDone={reload} />
      <Loaded data={data} reload={reload}>{(list) => <FileList files={list} onRemoved={reload} owner={(file) => list.find((row) => row.id === file.id)?.student?.displayName ?? tx("خاص بك", "Only you")} />}</Loaded>
    </Panel>
  );
}

function UploadForm({ students, studentId, onDone }: { students?: StudentRow[]; studentId?: string; onDone: () => Promise<void> }) {
  const tx = useText();
  const { busy, run, status } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const to = studentId ?? String(form.get("student") ?? "");
    void run(async () => {
      await apiUpload("/files", form.get("file") as File, { purpose: "LIBRARY", ...(to ? { studentId: to } : {}) });
      target.reset();
      await onDone();
      return tx("تم رفع الملف.", "File uploaded.");
    });
  }
  return (
    <form onSubmit={submit} className="mb-4">
      <fieldset disabled={busy} className="grid min-w-0 gap-3 font-bold">
        <label>{tx("ملف (حتى 20 ميجابايت)", "File (up to 20 MB)")}<input className={field} type="file" name="file" required accept={ACCEPT} /></label>
        {students && (
          <label>{tx("مشاركة مع", "Share with")}
            <select className={field} name="student"><option value="">{tx("بدون مشاركة", "Nobody")}</option>{students.map((row) => <option key={row.id} value={row.id}>{row.displayName}</option>)}</select>
          </label>
        )}
        {status}
        <button className={primary}>{busy ? tx("جارٍ الرفع…", "Uploading…") : tx("رفع", "Upload")}</button>
      </fieldset>
    </form>
  );
}

export function FileList({ files, onRemoved, owner }: { files: SharedFile[]; onRemoved?: () => Promise<void>; owner?: (file: SharedFile) => string }) {
  const tx = useText();
  const { busy, run, status } = useAction();
  if (!files.length) return <Empty>{tx("لا توجد ملفات.", "No files.")}</Empty>;
  return (
    <>
      {status}
      <ul className={rows}>
        {files.map((file) => (
          <Row key={file.id}>
            <a className="flex min-w-0 items-center gap-3" href={fileUrl(file.id)} target="_blank" rel="noopener noreferrer">
              <FileText className="shrink-0 text-teal" size={20} />
              <span className="min-w-0 break-words"><bdi className="font-bold">{file.name}</bdi><br /><small className="text-ink/60">{size(file.size)} · {formatDateTime(file.createdAt)}{owner && " · " + owner(file)}</small></span>
            </a>
            {onRemoved && (
              <button className="grid h-10 w-10 place-items-center rounded-xl text-rose-700 hover:bg-rose-50" disabled={busy} aria-label={tx("حذف ", "Delete ") + file.name}
                onClick={() => { if (confirm(tx("حذف الملف نهائيًا؟", "Delete this file for good?"))) void run(async () => { await apiMutate("/files/" + file.id, "DELETE"); await onRemoved(); }); }}>
                <Trash2 size={18} />
              </button>
            )}
          </Row>
        ))}
      </ul>
    </>
  );
}

export function StudentRecordView({ id }: { id: string }) {
  const tx = useText();
  const { data, reload } = useLoad<StudentRecord>("/students/" + id);
  const note = useAction();
  const assign = useAction();
  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const body = new FormData(target).get("body");
    void note.run(async () => { await apiMutate(`/students/${id}/notes`, "POST", { body }); target.reset(); await reload(); });
  }
  function addAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const due = String(form.get("dueAt"));
    void assign.run(async () => {
      await apiMutate(`/students/${id}/assignments`, "POST", { title: form.get("title"), instructions: form.get("instructions"), ...(due ? { dueAt: new Date(due).toISOString() } : {}) });
      target.reset();
      await reload();
      return tx("تم إرسال الواجب للطالب.", "Assignment sent to the student.");
    });
  }
  return (
    <Loaded data={data} reload={reload}>
      {(record) => (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-6 shadow-sm xl:col-span-2">
            <Avatar user={record.student} size="h-16 w-16 text-2xl" />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-black"><bdi>{record.student.displayName}</bdi></h2>
              <p className="text-sm text-ink/60">
                {record.lessons.filter((row) => row.status === "COMPLETED").length} {tx("درس مكتمل", "completed lessons")}
                {record.packages.map((pack) => <span key={pack.id}> · {tx("باقة ", "package ")}{pack.lessonsLeft}/{pack.lessonsTotal} ({pack.minutes} {tx("د", "min")})</span>)}
              </p>
            </div>
            <Link className={primary} href={"/tutor/messages?with=" + id}>{tx("مراسلة", "Message")}</Link>
          </section>
          <Panel title={tx("الواجبات", "Assignments")}>
            <form onSubmit={addAssignment} className="mb-5">
              <fieldset disabled={assign.busy} className="grid min-w-0 gap-3 font-bold">
                <label>{tx("عنوان الواجب", "Title")}<input className={field} name="title" required minLength={2} maxLength={160} /></label>
                <label>{tx("المطلوب", "Instructions")}<textarea className={field} name="instructions" rows={3} maxLength={8000} /></label>
                <label>{tx("آخر موعد (اختياري)", "Due (optional)")}<input className={field} name="dueAt" type="datetime-local" /></label>
                {assign.status}
                <button className={primary}>{tx("إضافة واجب", "Add assignment")}</button>
              </fieldset>
            </form>
            {record.assignments.length ? <ul className={rows}>{record.assignments.map((row) => <Grade key={row.id} row={row} reload={reload} />)}</ul> : <Empty>{tx("لا توجد واجبات.", "No assignments.")}</Empty>}
          </Panel>
          <div className="grid min-w-0 gap-6">
            <Panel title={tx("ملاحظات خاصة بك", "Private notes")} hint={tx("لا يراها الطالب", "Hidden from the student")}>
              <form onSubmit={addNote} className="mb-4 grid gap-3">
                <textarea className={field} name="body" aria-label={tx("ملاحظة", "Note")} required rows={3} maxLength={4000} />
                {note.status}
                <button className={primary} disabled={note.busy}>{tx("حفظ الملاحظة", "Save note")}</button>
              </form>
              <ul className={rows}>
                {record.notes.map((row) => (
                  <Row key={row.id}>
                    <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{row.body}<br /><small className="text-ink/60">{formatDateTime(row.createdAt)}</small></p>
                    <button className="text-rose-700" disabled={note.busy} aria-label={tx("حذف الملاحظة", "Delete note")} onClick={() => note.run(async () => { await apiMutate("/students/notes/" + row.id, "DELETE"); await reload(); })}><Trash2 size={18} /></button>
                  </Row>
                ))}
              </ul>
            </Panel>
            <Panel title={tx("ملفات مشتركة معه", "Shared files")}>
              <UploadForm studentId={id} onDone={reload} />
              <FileList files={record.files} onRemoved={reload} />
            </Panel>
            <Panel title={tx("سجل الدروس", "Lesson history")}>
              {record.lessons.length ? (
                <ul className={rows}>
                  {record.lessons.map((row) => (
                    <Row key={row.id}>
                      <div className="min-w-0">
                        <Link className="font-bold text-teal" href={"/lessons/" + row.id}>{formatDateTime(row.startsAt)}</Link>
                        {row.lessonSession?.tutorNotes && <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{row.lessonSession.tutorNotes}</p>}
                      </div>
                      <Badge tone={row.status === "COMPLETED" ? "good" : "wait"}>{row.status === "COMPLETED" ? tx("مكتمل", "Completed") : tx("مؤكد", "Confirmed")}</Badge>
                    </Row>
                  ))}
                </ul>
              ) : <Empty>{tx("لا توجد دروس فردية.", "No private lessons.")}</Empty>}
            </Panel>
          </div>
        </div>
      )}
    </Loaded>
  );
}

function Grade({ row, reload }: { row: Assignment; reload: () => Promise<void> }) {
  const tx = useText();
  const { busy, run, status } = useAction();
  const [open, setOpen] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const grade = String(form.get("grade"));
    void run(async () => { await apiMutate(`/students/assignments/${row.id}/grade`, "PATCH", { grade: grade === "" ? null : Number(grade), feedback: form.get("feedback") }); setOpen(false); await reload(); });
  }
  return (
    <li className="grid gap-2 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="min-w-0 break-words">{row.title}</strong>
        <Badge tone={row.grade !== null || row.feedback ? "good" : row.submittedAt ? "wait" : "plain"}>
          {row.grade !== null ? row.grade + " / 100" : row.feedback ? tx("تم التصحيح", "Reviewed") : row.submittedAt ? tx("بانتظار التصحيح", "To review") : tx("لم يُسلّم", "Not submitted")}
        </Badge>
      </div>
      {row.instructions && <p className="whitespace-pre-wrap break-words text-sm text-ink/70">{row.instructions}</p>}
      {row.dueAt && <small className="text-ink/60">{tx("آخر موعد ", "Due ")}{formatDateTime(row.dueAt)}</small>}
      {row.submittedAt && (
        <div className="rounded-xl bg-sand p-3 text-sm">
          <small className="text-ink/60">{tx("سُلّم ", "Submitted ")}{formatDateTime(row.submittedAt)}</small>
          <p className="whitespace-pre-wrap break-words">{row.answer}</p>
          {row.answerFileId && <a className="font-bold text-teal" href={fileUrl(row.answerFileId)} target="_blank" rel="noopener noreferrer">{tx("فتح الملف المرفق", "Open attached file")}</a>}
          {row.feedback && !open && <p className="mt-2 font-bold">{row.feedback}</p>}
        </div>
      )}
      {open && (
        <form onSubmit={submit} className="grid gap-3 font-bold">
          <label>{tx("الدرجة من 100 (اختياري)", "Grade out of 100 (optional)")}<input className={field} name="grade" type="number" min={0} max={100} defaultValue={row.grade ?? ""} /></label>
          <label>{tx("تعليقك", "Feedback")}<textarea className={field} name="feedback" rows={3} maxLength={4000} defaultValue={row.feedback ?? ""} /></label>
          <button className={primary} disabled={busy}>{tx("حفظ التصحيح", "Save review")}</button>
        </form>
      )}
      {status}
      <div className="flex gap-2">
        {row.submittedAt && <button className={quiet} onClick={() => setOpen(!open)}>{open ? tx("إغلاق", "Close") : tx("تصحيح", "Review")}</button>}
        <button className={danger} disabled={busy} onClick={() => { if (confirm(tx("حذف الواجب؟", "Delete this assignment?"))) void run(async () => { await apiMutate("/students/assignments/" + row.id, "DELETE"); await reload(); }); }}>{tx("حذف", "Delete")}</button>
      </div>
    </li>
  );
}

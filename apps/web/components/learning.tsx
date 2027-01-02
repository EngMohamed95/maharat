"use client";
import { FormEvent } from "react";
import { apiMutate, formatDateTime } from "../lib/api";
import { apiUpload, fileUrl, useLoad } from "../lib/platform";
import { Panel } from "./dashboard-shell";
import { Badge, Empty, field, Loaded, primary, useAction } from "./platform-ui";
import { ACCEPT, FileList, type Assignment, type SharedFile } from "./students";
import { useText } from "./ui";

type Person = { id: string; displayName: string };
type Mine = { assignments: (Assignment & { tutor: Person })[]; files: (SharedFile & { owner: Person })[] };

export function Learning() {
  const tx = useText();
  const { data, reload } = useLoad<Mine>("/learning");
  return (
    <Loaded data={data} reload={reload}>
      {({ assignments, files }) => (
        <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
          <Panel title={tx("واجباتي", "My assignments")}>
            {assignments.length ? <ul className="divide-y divide-ink/10">{assignments.map((row) => <Answer key={row.id} row={row} reload={reload} />)}</ul>
              : <Empty>{tx("لا توجد واجبات حاليًا.", "No assignments right now.")}</Empty>}
          </Panel>
          <Panel title={tx("ملفات من معلّميك", "Files from your tutors")}>
            <FileList files={files} owner={(file) => files.find((row) => row.id === file.id)?.owner.displayName ?? ""} />
          </Panel>
        </div>
      )}
    </Loaded>
  );
}

function Answer({ row, reload }: { row: Assignment & { tutor: Person }; reload: () => Promise<void> }) {
  const tx = useText();
  const { busy, run, status } = useAction();
  const graded = row.grade !== null || !!row.feedback;
  const late = !row.submittedAt && !!row.dueAt && Date.parse(row.dueAt) < Date.now();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file") as File;
    void run(async () => {
      const uploaded = file.size ? await apiUpload<{ id: string }>("/files", file, { purpose: "ANSWER" }) : null;
      const fileId = uploaded?.id ?? row.answerFileId;
      await apiMutate(`/learning/assignments/${row.id}/answer`, "POST", { answer: form.get("answer"), ...(fileId ? { fileId } : {}) });
      await reload();
      return tx("تم تسليم الواجب.", "Answer submitted.");
    });
  }
  return (
    <li className="grid gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><strong>{row.title}</strong><p className="text-sm text-ink/60">{row.tutor.displayName}{row.dueAt && ` · ${tx("آخر موعد ", "due ")}${formatDateTime(row.dueAt)}`}</p></div>
        <Badge tone={graded ? "good" : row.submittedAt ? "wait" : late ? "bad" : "plain"}>
          {row.grade !== null ? row.grade + " / 100" : graded ? tx("تم التصحيح", "Reviewed") : row.submittedAt ? tx("تم التسليم", "Submitted") : late ? tx("متأخر", "Late") : tx("مطلوب", "To do")}
        </Badge>
      </div>
      {row.instructions && <p className="whitespace-pre-wrap break-words">{row.instructions}</p>}
      {row.feedback && <p className="whitespace-pre-wrap break-words rounded-xl bg-emerald-50 p-3">{row.feedback}</p>}
      {graded ? row.answer && <p className="whitespace-pre-wrap break-words rounded-xl bg-sand p-3">{row.answer}</p> : (
        <details open={!row.submittedAt}>
          <summary className="cursor-pointer font-bold text-teal">{row.submittedAt ? tx("تعديل الإجابة", "Edit answer") : tx("كتابة الإجابة", "Write your answer")}</summary>
          <form onSubmit={submit} className="mt-3 grid gap-3 font-bold">
            <label>{tx("الإجابة", "Answer")}<textarea className={field} name="answer" rows={4} maxLength={8000} defaultValue={row.answer ?? ""} /></label>
            <label>{tx("ملف (اختياري، حتى 20 ميجابايت)", "File (optional, up to 20 MB)")}<input className={field} name="file" type="file" accept={ACCEPT} /></label>
            <button className={primary} disabled={busy}>{busy ? tx("جارٍ الإرسال…", "Sending…") : tx("تسليم", "Submit")}</button>
          </form>
        </details>
      )}
      {row.answerFileId && <a className="font-bold text-teal" href={fileUrl(row.answerFileId)} target="_blank" rel="noopener noreferrer">{tx("الملف المرفق", "Attached file")}</a>}
      {status}
    </li>
  );
}

"use client";
import { FormEvent, useEffect, useState } from "react";
import { API_URL, apiMutate } from "../lib/api";
import { useLoad } from "../lib/platform";
import { useReasons } from "./admin-platform";
import { Badge, danger, field, primary, quiet, useAction } from "./platform-ui";
import { useText } from "./ui";

const card = "rounded-3xl bg-white p-6 shadow-sm sm:p-8";
type Recording = {
  available: boolean; canSummarize: boolean; status: string | null; parts: number; busy: boolean; error: string | null; published: boolean; summary: string | null;
};

/** Recording and summary on the lesson page. */
export function RecordingPanel({ id, tutor }: { id: string; tutor: boolean }) {
  const tx = useText();
  const { data, reload } = useLoad<Recording>(`/lesson-tools/${id}/recording`);
  const { busy, run, status } = useAction();
  const [draft, setDraft] = useState<string>();
  useEffect(() => {
    if (!data?.busy) return;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [data?.busy, reload]);
  if (!data || (!tutor && !data.parts && !data.summary)) return null;
  const save = (publish: boolean) => run(async () => {
    await apiMutate(`/lesson-tools/${id}/summary`, "PATCH", { summary: draft ?? data.summary ?? "", publish });
    setDraft(undefined);
    await reload();
    return publish ? tx("الملخص ظاهر للطالب الآن.", "The student can see the summary now.") : tx("تم حفظ المسودة.", "Draft saved.");
  });
  return (
    <section className={card}>
      <h2 className="text-xl font-black">{tx("التسجيل والملخص", "Recording and summary")}</h2>
      {Array.from({ length: data.parts }, (_, i) => (
        <video key={i} className="mt-4 aspect-video w-full rounded-2xl bg-black" controls preload="metadata" src={`${API_URL}/lesson-tools/${id}/recording/video/${i + 1}`}
          aria-label={tx("تسجيل الحصة، جزء ", "Lesson recording, part ") + (i + 1)}
          onLoadedMetadata={(event) => {
            // Live recordings carry no length. Jumping to the end makes the browser work it out.
            const video = event.currentTarget;
            if (Number.isFinite(video.duration)) return;
            video.addEventListener("timeupdate", () => { video.currentTime = 0; }, { once: true });
            video.currentTime = 1e7;
          }} />
      ))}
      {tutor ? (
        <div className="mt-4 grid gap-3">
          {!data.parts && <p className="text-sm text-ink/60">{data.available ? tx("لا يوجد تسجيل لهذه الحصة.", "This lesson has no recording.") : tx("التسجيل غير مفعّل على الخادم.", "Recording is not enabled on the server.")}</p>}
          {data.parts > 0 && data.canSummarize && <button className={quiet} disabled={busy || data.busy} onClick={() => run(async () => { await apiMutate(`/lesson-tools/${id}/recording/summarize`, "POST"); setDraft(undefined); await reload(); })}>{data.busy ? tx("جارٍ تجهيز الملخص…", "Preparing the summary…") : tx("تلخيص بالذكاء الاصطناعي", "Summarize with AI")}</button>}
          {data.error && !data.busy && <p role="alert" className="text-sm font-bold text-rose-700">{tx("تعذّر التلخيص الآلي: ", "AI summary failed: ")}{data.error}</p>}
          <label className="font-bold">{tx("ملخص الحصة", "Lesson summary")} {data.summary && <Badge tone={data.published ? "good" : "wait"}>{data.published ? tx("ظاهر للطالب", "Visible to the student") : tx("مسودة", "Draft")}</Badge>}
            <textarea className={field} rows={8} maxLength={12000} disabled={data.busy} value={draft ?? data.summary ?? ""} onChange={(e) => setDraft(e.target.value)} placeholder={tx("راجع الملخص الآلي أو اكتب ملخصك", "Check the AI draft or write your own")} /></label>
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={busy || data.busy || !(draft ?? data.summary ?? "").trim()} onClick={() => save(true)}>{tx("حفظ ونشر للطالب", "Save and publish")}</button>
            <button className={quiet} disabled={busy || data.busy} onClick={() => save(false)}>{tx("حفظ كمسودة", "Save as draft")}</button>
            {data.parts > 0 && <button className={danger} disabled={busy} onClick={() => { if (confirm(tx("حذف التسجيل نهائيًا لك وللطالب؟", "Delete the recording for you and the student for good?"))) void run(async () => { await apiMutate(`/lesson-tools/${id}/recording`, "DELETE"); await reload(); }); }}>{tx("حذف التسجيل", "Delete recording")}</button>}
          </div>
        </div>
      ) : data.summary && <p className="mt-4 whitespace-pre-wrap break-words leading-8" dir="auto">{data.summary}</p>}
      {status}
    </section>
  );
}

type Dispute = { reason: string; details: string; status: string; resolution: string | null; createdAt: string };
export function DisputePanel({ id }: { id: string }) {
  const tx = useText();
  const reasons = useReasons();
  const { data, reload } = useLoad<{ dispute: Dispute | null }>("/disputes/booking/" + id);
  const { busy, run, status } = useAction();
  if (!data) return null;
  if (data.dispute) {
    const d = data.dispute;
    return (
      <section className={card}>
        <h2 className="mb-3 font-black">{tx("الاعتراض", "Dispute")} <Badge tone={d.status === "REFUNDED" ? "good" : d.status === "OPEN" ? "wait" : "bad"}>{d.status === "REFUNDED" ? tx("تم الاسترداد", "Refunded") : d.status === "OPEN" ? tx("قيد المراجعة", "In review") : tx("مرفوض", "Declined")}</Badge></h2>
        <p className="font-bold">{reasons[d.reason]}</p><p className="whitespace-pre-wrap break-words">{d.details}</p>
        {d.resolution && <p className="mt-3 rounded-xl bg-sand p-3">{d.resolution}</p>}
      </section>
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => { await apiMutate("/disputes", "POST", { bookingId: id, reason: form.get("reason"), details: String(form.get("details")).trim() }); await reload(); });
  }
  return (
    <details className={card}>
      <summary className="cursor-pointer font-bold">{tx("واجهت مشكلة؟ اطلب استرداد المبلغ", "Had a problem? Ask for a refund")}</summary>
      <form onSubmit={submit} className="mt-4 grid gap-3 font-bold">
        <label>{tx("السبب", "Reason")}<select className={field} name="reason" required>{Object.entries(reasons).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label>{tx("التفاصيل", "Details")}<textarea className={field} name="details" rows={4} required minLength={10} maxLength={3000} /></label>
        <p className="text-sm font-normal text-ink/60">{tx("تراجع الإدارة سجل دخول الطرفين للقاعة قبل القرار.", "An admin checks both sides' classroom attendance before deciding.")}</p>
        {status}
        <button className={primary} disabled={busy}>{tx("إرسال الطلب", "Send request")}</button>
      </form>
    </details>
  );
}

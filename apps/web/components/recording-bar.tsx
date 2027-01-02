"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiGet, apiMutate } from "../lib/api";
import { explain } from "../lib/platform";
import { canRecord, startRecording, type Sources } from "./recorder";
import { useText } from "./ui";

type State = { available: boolean; consent: { tutor: boolean; student: boolean }; status: string | null; canSummarize: boolean };

/** Recording starts only after both people agree, and stops as soon as either one changes their mind. */
export function RecordingBar({ lessonId, tutor, ready, sources }: { lessonId: string; tutor: boolean; ready: boolean; sources: Sources }) {
  const tx = useText();
  const [state, setState] = useState<State>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState(false);
  const active = useRef<ReturnType<typeof startRecording> | null>(null);
  const starting = useRef(false);
  const latest = useRef(sources);
  latest.current = sources;
  const load = useCallback(() => apiGet<State>(`/lesson-tools/${lessonId}/recording`).then(setState).catch(() => {}), [lessonId]);
  useEffect(() => {
    void load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);
  const agreed = !!state?.consent.tutor && !!state.consent.student;
  useEffect(() => {
    if (!tutor || !state) return;
    if (!agreed) {
      if (active.current) void active.current.stop();
      active.current = null;
      setRunning(false);
      return;
    }
    if (!ready || active.current || starting.current || error) return;
    starting.current = true;
    apiMutate<{ part: number }>(`/lesson-tools/${lessonId}/recording/start`, "POST")
      .then(({ part }) => {
        if (!starting.current) return;
        active.current = startRecording(lessonId, part, {
          videos: () => latest.current.videos(), board: () => latest.current.board(), audio: () => latest.current.audio(), names: latest.current.names,
        }, (problem) => {
          // After a withdrawal the last upload is refused on purpose.
          const expected = !active.current || (problem instanceof ApiError && problem.message === "Recording is not allowed");
          active.current = null;
          setRunning(false);
          if (!expected) setError(explain(problem));
        });
        setRunning(true);
      })
      .catch((problem) => setError(explain(problem)))
      .finally(() => { starting.current = false; });
  }, [tutor, state, agreed, ready, lessonId, error]);
  useEffect(() => () => { starting.current = false; void active.current?.stop(); active.current = null; }, []);
  async function consent(accept: boolean) {
    setBusy(true);
    setError("");
    try {
      // The server refuses video once consent is withdrawn, so the tutor's last seconds are uploaded first.
      if (!accept && active.current) await Promise.race([active.current.stop(), new Promise((resolve) => setTimeout(resolve, 15000))]);
      await apiMutate(`/lesson-tools/${lessonId}/recording/consent`, "POST", { accept });
      await load();
    } catch (problem) {
      setError(explain(problem));
    } finally {
      setBusy(false);
    }
  }
  if (!state?.available || (tutor && !canRecord())) return null;
  const own = tutor ? state.consent.tutor : state.consent.student;
  // The student is asked only after the tutor wants a recording.
  if (!tutor && !state.consent.tutor && !own) return null;
  const on = tutor ? running : agreed && state.status === "RECORDING";
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-white/10 bg-white/5 px-4 py-2 text-sm" role="status">
      {on && <b className="flex items-center gap-2 text-red-300"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />{tx("جارٍ تسجيل الحصة", "Recording")}</b>}
      {!own ? (
        <>
          <span>{tutor ? tx("يمكنك تسجيل الحصة بعد موافقة الطالب.", "You can record once the student agrees.")
            : tx("المعلّم يطلب تسجيل الصوت والصورة ليشاهده كل منكما لاحقًا. لو عمرك أقل من 18 سنة، وافق بعد إذن ولي أمرك.", "Your tutor wants to record audio and video for you both to watch later. If you are under 18, ask your guardian first.")}
            {state.canSummarize && tx(" قد يُحوَّل الصوت إلى نص وملخص عبر خدمة ذكاء اصطناعي خارجية.", " The audio may be sent to an external AI service to create a summary.")}</span>
          <button className="rounded-lg bg-teal px-3 py-1.5 font-bold" disabled={busy} onClick={() => consent(true)}>{tutor ? tx("طلب التسجيل", "Ask to record") : tx("أوافق", "I agree")}</button>
        </>
      ) : (
        <>
          {!agreed && <span>{tx("في انتظار موافقة الطالب على التسجيل…", "Waiting for the student to agree…")}</span>}
          <button className="rounded-lg border border-white/30 px-3 py-1.5 font-bold" disabled={busy} onClick={() => consent(false)}>{on ? tx("إيقاف التسجيل", "Stop recording") : tx("إلغاء", "Cancel")}</button>
        </>
      )}
      {error && <span role="alert" className="text-amber-300">{error} <button className="underline" onClick={() => setError("")}>{tx("إعادة المحاولة", "Retry")}</button></span>}
    </div>
  );
}

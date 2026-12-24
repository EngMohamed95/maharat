"use client";
import { localText } from "../lib/locale";
import { useText } from "./ui";

import { FormEvent, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate, ApiError } from "../lib/api";
import { useAccount } from "./account";

type Message = { id: string; author: string; name: string; tutor: boolean; text: string; at: number };
const time = new Intl.DateTimeFormat(localText("ar-EG-u-nu-latn", "en-GB"), {
  hour: "numeric",
  minute: "2-digit",
});

function Chat({ path, me, side }: { path: string; me: string; side?: "student" | "tutor" }) {
  const tx = useText();
  const [rows, setRows] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(tx("جارٍ الاتصال…", "Connecting…"));
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const version = useRef(0);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const before = version.current;
      try {
        const data = await apiGet<Message[]>(path);
        if (stopped) return;
        if (before === version.current) setRows(data);
        setStatus(tx("متصل", "Connected"));
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) {
          setRows([]);
          setStatus(tx("الشات غير متاح", "Chat unavailable"));
          return;
        }
        setStatus(tx("إعادة الاتصال…", "Reconnecting…"));
      }
      timer = setTimeout(poll, 2000);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [path]);
  const last = rows.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy || !draft.trim()) return;
    setBusy(true);
    setError("");
    try {
      const message = await apiMutate<Message>(path, "POST", { text: draft.trim(), side });
      version.current++;
      setRows((old) => (old.some((m) => m.id === message.id) ? old : [...old.slice(-99), message]));
      setDraft("");
    } catch {
      setError(tx("تعذّر الإرسال. حاول تاني.", "Could not send. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-3xl border border-ink/10 bg-white text-ink shadow-sm">
      <header className="flex items-center justify-between bg-ink px-5 py-4 text-white">
        <h2 className="font-black">
          {side === "tutor"
            ? tx("شاشة المدرس", "Tutor screen")
            : side === "student"
              ? tx("شاشة الطالب", "Student screen")
              : tx("شات الكورس", "Course chat")}
        </h2>
        <span className="flex items-center gap-2 text-xs">
          <span
            className={
              "h-2 w-2 rounded-full " + (status === tx("متصل", "Connected") ? "bg-emerald-400" : "bg-amber-300")
            }
          />
          {status}
        </span>
      </header>
      <div ref={log} role="log" className="h-80 space-y-3 overflow-y-auto p-4">
        {!rows.length && (
          <p className="pt-28 text-center text-sm text-ink/60">
            {tx("ابدأ المحادثة برسالة", "Start the conversation")}
          </p>
        )}
        {rows.map((m) => (
          <div
            key={m.id}
            className={
              "w-fit max-w-[88%] rounded-2xl px-4 py-2 " +
              (m.author === me ? "bg-teal text-white" : "ms-auto bg-sand")
            }
          >
            <p className="text-xs font-bold">
              {m.author === me ? tx("أنت", "You") : m.name}
              {m.tutor && !side ? tx(" · المدرس", " · Tutor") : ""}
            </p>
            <p dir="auto" className="my-1 whitespace-pre-wrap break-words">
              {m.text}
            </p>
            <p className="text-xs opacity-75">{time.format(m.at)}</p>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-ink/10 p-3">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          readOnly={busy}
          maxLength={1000}
          aria-label={tx("رسالتك", "Your message")}
          placeholder={tx("اكتب رسالة…", "Type a message…")}
          className="min-w-0 flex-1 rounded-xl bg-sand px-3"
        />
        <button
          disabled={busy || !draft.trim() || status !== tx("متصل", "Connected")}
          className="rounded-xl bg-teal px-5 py-3 font-bold text-white disabled:opacity-50"
        >
          {tx("إرسال", "Send")}
        </button>
      </form>
      {error && (
        <p role="alert" className="p-2 text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}

export function CourseChat({ id }: { id: string }) {
  const tx = useText();
  const { account } = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(()=>{if(new URLSearchParams(window.location.search).get("course")===id)setOpen(true)},[id]);
  if (!account) return null;
  return (
    <div className="mt-4">
      <button
        aria-expanded={open}
        className="rounded-xl bg-ink px-5 py-3 font-bold text-white"
        onClick={() => setOpen(!open)}
      >
        {open ? tx("إغلاق الشات", "Close chat") : tx("افتح شات الكورس", "Open course chat")}
      </button>
      {open && (
        <>
          <p className="my-3 text-xs">
            {tx(
              "المحادثة مشتركة مع المدرس والطلاب. آخر ١٠٠ رسالة مؤقتة وتُحذف بعد ساعة من الخمول أو عند إعادة تشغيل الخادم.",
              "Shared with the tutor and students. The last 100 messages expire after one idle hour or a server restart.",
            )}
          </p>
          <Chat path={"/courses/" + id + "/chat"} me={account.id} />
        </>
      )}
    </div>
  );
}

export function ChatDemo() {
  const tx = useText();
  const [room, setRoom] = useState("");
  useEffect(() => setRoom(crypto.randomUUID()), []);
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-black">{tx("تجربة شات الكورس", "Course chat demo")}</h1>
      <p className="mb-6 mt-3">
        {tx(
          "ابعت رسالة من شاشة المدرس وردّ من شاشة الطالب. التجربة منفصلة عن الكورسات الحقيقية.",
          "Send from the tutor screen and reply as a student. This demo is separate from real courses.",
        )}
      </p>
      {room && (
        <div key={room} className="grid gap-5 md:grid-cols-2">
          <Chat path={"/chat-demo/" + room} me="tutor" side="tutor" />
          <Chat path={"/chat-demo/" + room} me="student" side="student" />
        </div>
      )}
      <button className="mt-5 font-bold text-teal" onClick={() => setRoom(crypto.randomUUID())}>
        {tx("بدء تجربة جديدة", "Start new demo")}
      </button>
    </main>
  );
}

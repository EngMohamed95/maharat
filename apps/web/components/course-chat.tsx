"use client";
import { localText } from "../lib/locale";
import { useText } from "./ui";

import { FormEvent, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate, ApiError } from "../lib/api";
import { useAccount } from "./account";

export type ChatMessage = { id: string; author: string; name: string; tutor: boolean; text: string; at: number };
const PAGE = 100;
const time = new Intl.DateTimeFormat(localText("ar-EG-u-nu-latn", "en-GB"), {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
export const messageTime = (at: number) => time.format(at);

function merge(old: ChatMessage[], add: ChatMessage[]) {
  const seen = new Set(old.map((m) => m.id));
  const fresh = add.filter((m) => !seen.has(m.id));
  return fresh.length ? [...old, ...fresh].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)) : old;
}

/** Saved chat. The course page and the video classroom both read and write the same conversation. */
export function useChat(path: string) {
  const [rows, setRows] = useState<ChatMessage[]>([]);
  const [state, setState] = useState<"connecting" | "online" | "retrying" | "closed">("connecting");
  const [more, setMore] = useState(false);
  const newest = useRef(0);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    newest.current = 0;
    setRows([]);
    async function poll() {
      try {
        const first = !newest.current;
        const data = await apiGet<ChatMessage[]>(path + (first ? "" : "?after=" + newest.current));
        if (stopped) return;
        if (first) setMore(data.length === PAGE);
        newest.current = Math.max(newest.current, data.at(-1)?.at ?? 0);
        setRows((old) => merge(old, data));
        setState("online");
      } catch (e) {
        if (stopped) return;
        if (e instanceof ApiError && [401, 403, 404].includes(e.status)) {
          setRows([]);
          setState("closed");
          return;
        }
        setState("retrying");
      }
      timer = setTimeout(poll, 2500);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [path]);
  async function send(text: string, side?: string) {
    const message = await apiMutate<ChatMessage>(path, "POST", { text, side });
    setRows((old) => merge(old, [message]));
  }
  async function older() {
    const data = await apiGet<ChatMessage[]>(path + "?before=" + rows[0].id);
    setMore(data.length === PAGE);
    setRows((old) => merge(old, data));
  }
  /** The whole conversation, including messages that are not on screen yet. */
  async function all() {
    let list = rows;
    for (let next = more; next; ) {
      const data = await apiGet<ChatMessage[]>(path + "?before=" + list[0].id);
      list = merge(list, data);
      next = data.length === PAGE;
    }
    return list;
  }
  return { rows, state, more, send, older, all };
}

export function saveChat(title: string, rows: ChatMessage[]) {
  const lines = rows.map((m) => messageTime(m.at) + " · " + m.name + (m.tutor ? localText(" (المدرس)", " (Tutor)") : "") + ": " + m.text);
  // The byte order mark lets older Windows editors show Arabic correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff" + title + "\r\n\r\n" + lines.join("\r\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = title.replace(/[\\/:*?"<>|]/g, " ").trim() + ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function Chat({ path, me, side, title }: { path: string; me: string; side?: "student" | "tutor"; title?: string }) {
  const tx = useText();
  const { rows, state, more, send: post, older, all } = useChat(path);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const status = {
    connecting: tx("جارٍ الاتصال…", "Connecting…"),
    online: tx("متصل", "Connected"),
    retrying: tx("إعادة الاتصال…", "Reconnecting…"),
    closed: tx("الشات غير متاح", "Chat unavailable"),
  }[state];
  const last = rows.at(-1)?.id;
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [last]);

  async function run(work: () => Promise<void>, failure: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }
  function send(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    void run(async () => {
      await post(draft.trim(), side);
      setDraft("");
    }, tx("تعذّر الإرسال. حاول تاني.", "Could not send. Try again."));
  }
  const loadFailed = tx("تعذّر تحميل الرسائل. حاول تاني.", "Could not load messages. Try again.");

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
              "h-2 w-2 rounded-full " + (state === "online" ? "bg-emerald-400" : "bg-amber-300")
            }
          />
          {status}
        </span>
      </header>
      <div ref={log} role="log" className="h-80 space-y-3 overflow-y-auto p-4">
        {more && (
          <button disabled={busy} className="mx-auto block font-bold text-teal" onClick={() => void run(older, loadFailed)}>
            {tx("عرض رسائل أقدم", "Show older messages")}
          </button>
        )}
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
            <p className="text-xs opacity-75">{messageTime(m.at)}</p>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-ink/10 p-3">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          readOnly={busy}
          maxLength={1500}
          aria-label={tx("رسالتك", "Your message")}
          placeholder={tx("اكتب رسالة…", "Type a message…")}
          className="min-w-0 flex-1 rounded-xl bg-sand px-3"
        />
        <button
          disabled={busy || !draft.trim() || state !== "online"}
          className="rounded-xl bg-teal px-5 py-3 font-bold text-white disabled:opacity-50"
        >
          {tx("إرسال", "Send")}
        </button>
      </form>
      {title && rows.length > 0 && (
        <button
          disabled={busy}
          className="px-4 pb-3 text-sm font-bold text-teal disabled:opacity-50"
          onClick={() => void run(async () => saveChat(title, await all()), loadFailed)}
        >
          {tx("تحميل نسخة من الشات", "Download a copy")}
        </button>
      )}
      {error && (
        <p role="alert" className="p-2 text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}

export function CourseChat({ id, title }: { id: string; title: string }) {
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
              "المحادثة محفوظة ومشتركة بين المدرس والطلاب المسجلين، ومعاها رسائل فصل الفيديو. تقدر ترجع لها في أي وقت.",
              "Saved and shared by the tutor and enrolled students, including messages from the video classroom. Come back to it any time.",
            )}
          </p>
          <Chat path={"/courses/" + id + "/chat"} me={account.id} title={tx("شات كورس ", "Course chat - ") + title} />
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

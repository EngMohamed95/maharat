"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate, formatDateTime, formatRelative } from "../lib/api";
import { explain, useLoad } from "../lib/platform";
import { useAccount, Avatar } from "./account";
import { Empty, Loaded, primary, useAction } from "./platform-ui";
import { useText } from "./ui";

type Person = { id: string; displayName: string; avatar?: string | null };
type Thread = { id: string; with: Person; last: string; at: string; unread: boolean };
type Message = { id: string; senderId: string; body: string; masked: boolean; createdAt: string };
type Page = { with: Person; contactsOpen: boolean; messages: Message[] };

/** ?with=<user id> opens (or starts) the conversation with that person. */
export function Messages() {
  const tx = useText();
  const { data, reload } = useLoad<Thread[]>("/conversations");
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const person = new URLSearchParams(location.search).get("with");
    if (!person) return;
    apiMutate<{ id: string }>("/conversations", "POST", { userId: person }).then(({ id }) => setActive(id), (e) => setError(explain(e)));
  }, []);
  useEffect(() => {
    const timer = setInterval(reload, 15000);
    return () => clearInterval(timer);
  }, [reload]);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
      <section className={"rounded-3xl bg-white p-3 shadow-sm " + (active ? "max-lg:hidden" : "")}>
        {error && <p role="alert" className="p-3 font-bold text-rose-700">{error}</p>}
        <Loaded data={data} reload={reload}>
          {(list) => list.length ? (
            <ul>
              {list.map((row) => (
                <li key={row.id}>
                  <button aria-pressed={row.id === active} className="flex w-full items-center gap-3 rounded-2xl p-3 text-start hover:bg-sand aria-pressed:bg-sand" onClick={() => setActive(row.id)}>
                    <Avatar user={{ displayName: row.with.displayName, avatar: row.with.avatar ?? null }} size="h-11 w-11 text-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="flex justify-between gap-2"><bdi className="truncate font-bold">{row.with.displayName}</bdi><small className="shrink-0 text-ink/50">{formatRelative(row.at)}</small></span>
                      <span className={"block truncate text-sm " + (row.unread && row.id !== active ? "font-bold" : "text-ink/60")}>{row.last}</span>
                    </span>
                    {row.unread && row.id !== active && <span className="h-2.5 w-2.5 rounded-full bg-teal" aria-label={tx("غير مقروءة", "Unread")} />}
                  </button>
                </li>
              ))}
            </ul>
          ) : <Empty>{tx("لا توجد محادثات بعد. ابدأ من صفحة المعلّم أو الطالب.", "No conversations yet. Start one from a tutor or student page.")}</Empty>}
        </Loaded>
      </section>
      {active ? <ThreadView key={active} id={active} onBack={() => setActive(null)} onSent={reload} /> : <div className="max-lg:hidden"><Empty>{tx("اختر محادثة.", "Choose a conversation.")}</Empty></div>}
    </div>
  );
}

function ThreadView({ id, onBack, onSent }: { id: string; onBack: () => void; onSent: () => void }) {
  const tx = useText();
  const { account } = useAccount();
  const [page, setPage] = useState<Page | null>();
  const [text, setText] = useState("");
  const { busy, run, status } = useAction();
  const newest = useRef(0);
  const log = useRef<HTMLDivElement>(null);
  const add = useCallback((incoming: Message[]) => {
    for (const row of incoming) newest.current = Math.max(newest.current, Date.parse(row.createdAt));
    setPage((old) => {
      if (!old) return old;
      const known = new Set(old.messages.map((row) => row.id));
      const fresh = incoming.filter((row) => !known.has(row.id));
      return fresh.length ? { ...old, messages: [...old.messages, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) } : old;
    });
  }, []);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await apiGet<Page>(`/conversations/${id}/messages` + (newest.current ? "?after=" + newest.current : ""));
        if (stopped) return;
        setPage((old) => (old ? { ...old, contactsOpen: next.contactsOpen } : { ...next, messages: [] }));
        add(next.messages);
      } catch {
        if (!stopped) setPage((old) => old ?? null);
      }
      if (!stopped) timer = setTimeout(poll, document.hidden ? 20000 : 4000);
    }
    void poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, add]);
  const count = page?.messages.length;
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [count]);
  function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    void run(async () => {
      add([await apiMutate<Message>(`/conversations/${id}/messages`, "POST", { text })]);
      setText("");
      onSent();
    });
  }
  return (
    <section className="flex h-[70dvh] min-w-0 flex-col rounded-3xl bg-white p-4 shadow-sm sm:p-6">
      <header className="flex items-center gap-3 border-b border-ink/10 pb-3"><button className="font-bold text-teal lg:hidden" onClick={onBack}>{tx("→ رجوع", "← Back")}</button><h2 className="text-lg font-black"><bdi>{page?.with.displayName}</bdi></h2></header>
      {page && !page.contactsOpen && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{tx("لحمايتك، أرقام الهواتف والروابط وحسابات التواصل تُخفى تلقائيًا حتى أول حجز.", "For your safety, phone numbers, links and social accounts are hidden until the first booking.")}</p>}
      <div ref={log} role="log" className="my-4 min-h-0 flex-1 space-y-3 overflow-y-auto">
        {page === null && <p role="alert" className="text-rose-700">{tx("تعذّر تحميل المحادثة.", "Could not load the conversation.")}</p>}
        {page?.messages.map((row) => {
          const mine = row.senderId === account?.id;
          return (
            <div key={row.id} className={"w-fit max-w-[85%] rounded-2xl px-4 py-3 " + (mine ? "ms-auto bg-ink text-white" : "bg-sand")}>
              <p dir="auto" className="whitespace-pre-wrap break-words">{row.body}</p>
              <small className={mine ? "text-white/70" : "text-ink/50"}>{formatDateTime(row.createdAt)}{row.masked && " · " + tx("تم إخفاء بيانات تواصل", "contact details hidden")}</small>
            </div>
          );
        })}
      </div>
      {status}
      <form onSubmit={send} className="flex items-end gap-2">
        <textarea className="min-h-12 min-w-0 flex-1 resize-none rounded-xl border border-ink/15 p-3" rows={1} maxLength={3000} aria-label={tx("رسالة", "Message")} placeholder={tx("اكتب رسالة…", "Write a message…")} value={text} disabled={!page}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
        <button className={primary} disabled={busy || !page || !text.trim()}>{tx("إرسال", "Send")}</button>
      </form>
    </section>
  );
}

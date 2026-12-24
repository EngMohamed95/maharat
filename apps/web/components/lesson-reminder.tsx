"use client";
import { useText } from "./ui";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { apiGet } from "../lib/api";
import { useAccount } from "./account";

type Invite = { token: string; id: string; title: string; name: string; start: number; end: number };

export function LessonReminder() {
  const { account } = useAccount();
  if (!account?.roles.some((role) => role === "TUTOR" || role === "STUDENT")) return null;
  return <Alerts key={account.id} />;
}

function Alerts() {
  const tx = useText();
  const path = usePathname();
  const [active, setActive] = useState<Invite[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => {
    let stopped = false,
      pending = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (pending || stopped) return;
      clearTimeout(timer);
      pending = true;
      let delay = 30000;
      try {
        const { lessons, now } = await apiGet<{ lessons: Invite[]; now: number }>("/lessons/reminders");
        if (stopped) return;
        setActive(lessons.filter((b) => b.start <= now && b.end > now));
        for (const b of lessons) {
          delay = Math.min(delay, (b.start > now ? b.start : b.end) - now);
        }
      } catch {
        if (!stopped) setActive([]);
      } finally {
        pending = false;
        if (!stopped) timer = setTimeout(refresh, Math.max(250, delay));
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const invite = active.find(
    (b) => !hidden.includes(b.id) && !path.startsWith("/lessons/v1_") && path !== "/lessons/" + b.id,
  );
  if (!invite) return null;
  return (
    <aside
      role="alert"
      className="fixed inset-x-4 bottom-5 z-[100] rounded-3xl bg-ink p-5 text-white shadow-2xl sm:left-6 sm:right-auto sm:w-96"
    >
      <div className="flex items-center justify-between">
        <strong className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          {tx("بدأت حصتك الآن", "Your lesson has started")}
        </strong>
        <button
          aria-label={tx("إخفاء التنبيه", "Dismiss")}
          className="px-2 text-2xl"
          onClick={() => setHidden((ids) => [...ids, invite.id])}
        >
          ×
        </button>
      </div>
      <p className="my-3 break-words">
        {invite.title}
        {tx(" مع ", " with ")}
        {invite.name}
      </p>
      <Link
        href={"/lessons/" + invite.token + "?join=1"}
        className="block rounded-2xl bg-coral p-3 text-center font-black text-ink"
      >
        {tx("انضم للفصل الآن", "Join classroom now")}
      </Link>
      <p className="mt-3 text-center text-xs text-white/80">
        {tx("الكاميرا والميكروفون مغلقان عند الدخول", "Camera and microphone are off on entry")}
      </p>
    </aside>
  );
}

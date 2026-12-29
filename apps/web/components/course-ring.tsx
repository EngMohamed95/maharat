"use client";
import { BellRing, Video } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apiGet } from "../lib/api";
import { useAccount } from "./account";
import { useText } from "./ui";

/** Fired on window when a course the student joined starts, so open pages can refresh themselves. */
export const COURSE_STARTED = "maharat-course-started";
const POLL_MS = 5000;
const RING_EVERY_MS = 2500;
const RING_FOR_MS = 30000;

type Started = { id: string; title: string; tutor: string; startedAt: string };
const keyOf = (course: Started) => course.id + "@" + course.startedAt;

function remember(kind: "rung" | "hidden", key: string) {
  try {
    localStorage.setItem("maharat-course-" + kind, JSON.stringify([...recall(kind), key].slice(-50)));
  } catch {}
}
function recall(kind: "rung" | "hidden"): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("maharat-course-" + kind) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** Two short phone-like bursts, synthesised so no audio file has to load. */
function playRing(audio: AudioContext) {
  for (const offset of [0, 0.5]) {
    const at = audio.currentTime + offset;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.03);
    gain.gain.setValueAtTime(0.25, at + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    gain.connect(audio.destination);
    for (const frequency of [880, 1108]) {
      const tone = audio.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(at);
      tone.stop(at + 0.42);
    }
  }
}

export function CourseRing() {
  const { account } = useAccount();
  if (!account?.roles.includes("STUDENT")) return null;
  return <Ring key={account.id} />;
}

function Ring() {
  const tx = useText();
  const path = usePathname();
  const [started, setStarted] = useState<Started[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const audio = useRef<AudioContext | null>(null);

  // Browsers allow sound only after the visitor interacts with the page.
  useEffect(() => {
    const unlock = () => {
      try {
        audio.current ??= new AudioContext();
        if (audio.current.state === "suspended") void audio.current.resume();
      } catch {}
    };
    unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    let stopped = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout>;
    const seen = new Set<string>();
    const syncHidden = () => setHidden(recall("hidden"));
    async function refresh() {
      if (stopped || pending) return;
      clearTimeout(timer);
      pending = true;
      try {
        const rows = await apiGet<Started[]>("/lessons/courses/started");
        if (stopped) return;
        setStarted(rows);
        const fresh = rows.filter((course) => !seen.has(keyOf(course)));
        fresh.forEach((course) => seen.add(keyOf(course)));
        if (fresh.length) window.dispatchEvent(new Event(COURSE_STARTED));
      } catch {
        // Keep the current alert during a brief network failure.
      } finally {
        pending = false;
        if (!stopped) timer = setTimeout(refresh, POLL_MS);
      }
    }
    syncHidden();
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", syncHidden);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", syncHidden);
    };
  }, []);

  const course = started.find((c) => !hidden.includes(keyOf(c)) && path !== "/live/" + c.id);
  const ringing = course && keyOf(course);

  // One tab rings, once per start. A tab claims the ring only when it can actually play sound.
  useEffect(() => {
    if (!ringing) return;
    let endsAt = 0;
    const tick = () => {
      if (audio.current?.state !== "running") return;
      if (!endsAt) {
        if (recall("rung").includes(ringing)) return clearInterval(timer);
        remember("rung", ringing);
        endsAt = Date.now() + RING_FOR_MS;
      }
      if (Date.now() >= endsAt) return clearInterval(timer);
      playRing(audio.current);
      navigator.vibrate?.([300, 200, 300]);
    };
    const timer = setInterval(tick, RING_EVERY_MS);
    tick();
    return () => clearInterval(timer);
  }, [ringing]);

  if (!course) return null;
  const dismiss = () => {
    remember("hidden", keyOf(course));
    setHidden(recall("hidden"));
  };
  return (
    <aside
      role="alert"
      className="fixed inset-x-4 top-5 z-[110] mx-auto max-w-md rounded-3xl bg-ink p-5 text-white shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3">
        <strong className="flex items-center gap-3 text-lg">
          <BellRing className="animate-bounce text-emerald-400 motion-reduce:animate-none" size={24} />
          {tx("الكورس بدأ الآن", "Your course has started")}
        </strong>
        <button aria-label={tx("إخفاء التنبيه", "Dismiss")} className="px-2 text-2xl" onClick={dismiss}>
          ×
        </button>
      </div>
      <p className="my-3 break-words">
        <bdi className="font-bold">{course.title}</bdi>
        {tx(" مع ", " with ")}
        <bdi>{course.tutor}</bdi>
      </p>
      <Link
        href={"/live/" + course.id}
        onClick={dismiss}
        className="flex items-center justify-center gap-2 rounded-2xl bg-teal p-3 font-black text-white"
      >
        <Video size={20} />
        {tx("دخول الكورس", "Join course")}
      </Link>
    </aside>
  );
}

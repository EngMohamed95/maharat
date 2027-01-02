"use client";
import { useState, type ReactNode } from "react";
import { explain } from "../lib/platform";
import { Notice, Skeleton, useText } from "./ui";

export const field = "mt-2 block w-full min-w-0 rounded-xl border border-ink/15 bg-white p-3 font-normal focus:outline-teal";
export const primary = "rounded-xl bg-ink px-5 py-3 font-bold text-white disabled:opacity-50";
export const quiet = "rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold disabled:opacity-50";
export const danger = "rounded-full border border-rose-200 px-4 py-2 text-sm font-bold text-rose-700 disabled:opacity-50";

/** Shows a loading or failed state until the data has arrived. */
export function Loaded<T>({ data, reload, children }: { data: T | null | undefined; reload: () => void; children: (data: T) => ReactNode }) {
  const tx = useText();
  if (data === undefined) return <Skeleton />;
  if (data === null)
    return (
      <Notice error>
        {tx("تعذّر تحميل البيانات. ", "Could not load the data. ")}
        <button className="font-bold underline" onClick={reload}>{tx("إعادة المحاولة", "Retry")}</button>
      </Notice>
    );
  return <>{children(data)}</>;
}

/** Runs one action at a time and reports its result next to the form. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(work: () => Promise<string | void>) {
    if (busy) return false;
    setBusy(true);
    setResult(null);
    try {
      const text = await work();
      if (text) setResult({ ok: true, text });
      return true;
    } catch (error) {
      setResult({ ok: false, text: explain(error) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const status = result && (
    <p role={result.ok ? "status" : "alert"} className={"font-bold " + (result.ok ? "text-teal" : "text-rose-700")}>{result.text}</p>
  );
  return { busy, run, status };
}

const tones = { good: "bg-emerald-50 text-emerald-700", wait: "bg-amber-50 text-amber-800", bad: "bg-rose-50 text-rose-700", plain: "bg-ink/5 text-ink/70" };
export type Tone = keyof typeof tones;
export function Badge({ tone = "plain", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={"inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold " + tones[tone]}>{children}</span>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-sand p-5 text-center text-sm text-ink/60">{children}</p>;
}
export function Row({ children }: { children: ReactNode }) {
  return <li className="flex flex-wrap items-center justify-between gap-3 py-3">{children}</li>;
}
export const rows = "divide-y divide-ink/10";
export function size(bytes: number) {
  const text = bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
  // Isolated, so it does not reorder the Arabic date next to it.
  return "\u2068" + text + "\u2069";
}

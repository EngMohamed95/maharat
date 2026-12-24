import { useEffect, useState } from "react";
import type { Tutor } from "./directory";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
// Only request availability on demand. Limit concurrency and cancel stale filter work.
export function useAvailability(rows: Tutor[], duration: string) {
  const [result, set] = useState<{ duration: string; rows: Tutor[]; ids: Set<string> | null }>();
  useEffect(() => {
    if (!duration) { set(undefined); return; }
    const controller = new AbortController(),
      { signal } = controller;
    const ids = new Set<string>();
    let cursor = 0;
    async function worker() {
      while (!signal.aborted && cursor < rows.length) {
        const row = rows[cursor++];
        const response = await fetch(API + "/tutors/" + row.userId + "/slots?duration=" + duration, {
          signal,
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const slots: string[] = await response.json();
        if (slots.length) ids.add(row.userId);
      }
    }
    Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker))
      .then(() => {
        if (!signal.aborted) set({ rows, duration, ids });
      })
      .catch(() => {
        if (!signal.aborted) {
          controller.abort();
          set({ rows, duration, ids: null });
        }
      });
    return () => controller.abort();
  }, [rows, duration]);
  return duration && rows === result?.rows && result.duration === duration ? result.ids : undefined;
}

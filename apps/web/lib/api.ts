import { localText } from "./locale";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";

export type LoadState = "loading" | "ready" | "unauthorized" | "forbidden" | "error";

export type ScheduleOverlap = {kind:"lesson"|"group"; title?:string; startsAt:string; endsAt:string};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly conflicts?: ScheduleOverlap[],
  ) {
    super(message);
  }
}

function messageFrom(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "message" in payload) {
    const message = (payload as { message: unknown }).message;
    if (Array.isArray(message)) return message.join("، ");
    if (typeof message === "string") return message;
  }
  return fallback;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { credentials: "include", cache: "no-store" });
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      response.status,
      messageFrom(payload, localText("تعذر تحميل البيانات", "Unable to load data")),
    );
  return payload as T;
}

export async function apiMutate<T>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  const csrf = await apiGet<{ csrfToken: string }>("/auth/csrf");
  const response = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include",
    headers: { "content-type": "application/json", "x-csrf-token": csrf.csrfToken },
    body: JSON.stringify(body ?? {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(response.status, messageFrom(payload, localText("تعذر تنفيذ العملية", "Action failed")), Array.isArray(payload?.conflicts) ? payload.conflicts : undefined);
  return payload as T;
}

export function stateFromError(error: unknown): LoadState {
  if (error instanceof ApiError && error.status === 401) return "unauthorized";
  if (error instanceof ApiError && error.status === 403) return "forbidden";
  return "error";
}

const locale = () => localText("ar-EG-u-nu-latn", "en-GB");

export function formatMoney(amountMinor: number, currency: string) {
  return new Intl.NumberFormat(locale(), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 2,
  }).format(amountMinor / 100);
}

export function formatMoneyList(rows: { amountMinor: number; currency: string }[]) {
  return rows.length
    ? rows.map((row) => formatMoney(row.amountMinor, row.currency)).join(" + ")
    : formatMoney(0, "USD");
}

export function formatDateTime(value: string | Date) {
  return new Intl.DateTimeFormat(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
  }).format(new Date(value));
}

export function formatRelative(value: string | Date) {
  const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  if (Math.abs(minutes) < 24 * 60) return formatter.format(Math.round(minutes / 60), "hour");
  return formatter.format(Math.round(minutes / (24 * 60)), "day");
}

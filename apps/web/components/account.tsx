"use client";
import { useText } from "./ui";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apiGet, apiMutate, ApiError } from "../lib/api";

export type Account = {
  id: string;
  email: string;
  displayName: string;
  avatar: string | null;
  bio: string;
  roles: string[];
  /** Registered as a tutor and still waiting for admin approval. */
  applying: boolean;
};
type Session = { account: Account | null | undefined; refresh: () => Promise<void>; failed: boolean };
const Context = createContext<Session | null>(null);
export function useAccount() {
  return useContext(Context)!;
}
/** Tutor accounts (approved or awaiting approval) only teach: they never browse or book other tutors' lessons. */
export function teachesOnly(a: Account) {
  return !a.roles.includes("ADMIN") && (a.applying || a.roles.includes("TUTOR"));
}
/** Marketplace and student pages. A tutor may still preview their own public profile. */
function learnerPage(pathname: string, a: Account) {
  return /^\/(student(\/|$)|tutors\/|$)/.test(pathname) && pathname !== "/tutors/" + a.id;
}
export function dashboard(a: Account) {
  return "/" + dashboardRole(a);
}
/** The dashboard area a page belongs to for this account, so shared pages open inside the same layout. */
export function dashboardRole(a: Account): "admin" | "tutor" | "student" {
  return a.roles.includes("ADMIN") ? "admin" : teachesOnly(a) ? "tutor" : "student";
}
export function sessionChanged() {
  try {
    localStorage.setItem("maharat-session", String(Date.now()));
  } catch {}
}
export function AccountProvider({ children }: { children: ReactNode }) {
  const tx = useText();
  const [account, setAccount] = useState<Account | null>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const known = useRef(false);
  const pathname = usePathname();
  const router = useRouter();
  const refresh = useCallback(async () => {
    const n = ++request.current;
    try {
      const data = await apiGet<Account>("/account");
      if (n === request.current) {
        known.current = true;
        setAccount(data);
        setFailed(false);
      }
    } catch (e) {
      if (n === request.current) {
        const signedOut = e instanceof ApiError && e.status === 401;
        // A dropped background refresh must not replace the page (or a running lesson) of someone signed in.
        setAccount((old) => (signedOut ? null : (old ?? null)));
        setFailed(!signedOut && !known.current);
        if (signedOut) known.current = false;
      }
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    const storage = (e: StorageEvent) => {
      if (e.key === "maharat-session") location.reload();
    };
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", show);
    window.addEventListener("focus", refresh);
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [refresh]);
  const teacher = !!account && teachesOnly(account);
  const awaiting = teacher && account.applying && (learnerPage(pathname, account) || /^\/tutor(\/|$)/.test(pathname));
  const leaving = teacher && !account.applying && learnerPage(pathname, account);
  useEffect(() => {
    if (leaving) router.replace("/tutor/courses");
  }, [leaving, router]);
  const privatePage = /^\/(student|tutor|admin|account|lessons)(\/|$)/.test(pathname);
  return (
    <Context.Provider value={{ account, refresh, failed }}>
      {privatePage && !account ? (
        <main className="mx-auto mt-20 max-w-md space-y-5 rounded-3xl bg-white p-8 text-center shadow-card">
          {failed ? (
            <button onClick={refresh}>{tx("تعذّر الاتصال. حاول مجددًا", "Connection failed. Try again.")}</button>
          ) : account === undefined ? (
            tx("جارٍ تحميل الحساب…", "Loading account…")
          ) : (
            <>
              <p className="font-bold">{tx("سجّل الدخول لعرض هذه الصفحة.", "Sign in to see this page.")}</p>
              <Link
                className="block rounded-xl bg-ink p-3 text-white"
                href={
                  pathname.startsWith("/lessons/")
                    ? "/login?lesson=" +
                      encodeURIComponent(pathname.split("/")[2]) +
                      (new URLSearchParams(window.location.search).get("join") === "1" ? "&join=1" : "")
                    : "/login"
                }
              >
                {tx("تسجيل الدخول", "Log in")}
              </Link>
              <Link href="/" className="block text-teal">
                {tx("الرئيسية", "Home")}
              </Link>
            </>
          )}
        </main>
      ) : awaiting ? (
        <AwaitingApproval />
      ) : leaving ? (
        <p className="mt-20 text-center text-ink/60">{tx("جارٍ التحميل…", "Loading…")}</p>
      ) : (
        <Identity key={privatePage ? account?.id : "public"}>{children}</Identity>
      )}
    </Context.Provider>
  );
}

function AwaitingApproval() {
  const tx = useText();
  return (
    <main className="mx-auto mt-20 max-w-md space-y-5 rounded-3xl bg-white p-8 text-center shadow-card">
      <h1 className="text-2xl font-black">{tx("طلب التدريس قيد المراجعة", "Tutor application under review")}</h1>
      <p className="leading-7">
        {tx(
          "بعد موافقة الإدارة هتقدر تنشئ كورساتك من هنا.",
          "Once an administrator approves it, you can create your courses here.",
        )}
      </p>
      <div className="flex justify-center">
        <AccountMenu />
      </div>
    </main>
  );
}

function Identity({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function Avatar({
  user,
  size = "h-10 w-10",
}: {
  user: { displayName: string; avatar?: string | null };
  size?: string;
}) {
  return user.avatar ? (
    <img loading="lazy" alt="" src={user.avatar} className={size + " shrink-0 rounded-full object-cover"} />
  ) : (
    <span className={size + " grid shrink-0 place-items-center rounded-full bg-teal font-black text-white"}>
      {user.displayName.at(0)}
    </span>
  );
}

export function GuestOnly({ children }: { children: ReactNode }) {
  const { account, failed } = useAccount();
  return account === null && !failed ? <>{children}</> : null;
}

export function AccountMenu() {
  const tx = useText();
  const { account, failed, refresh } = useAccount();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, []);
  if (failed)
    return (
      <button className="text-sm" onClick={refresh}>
        {tx("إعادة تحميل الحساب", "Reload account")}
      </button>
    );
  if (account === undefined) return <span className="h-10 w-28 animate-pulse rounded-full bg-ink/5" />;
  if (!account)
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-full px-1 py-2 text-xs font-black sm:px-4 sm:text-sm"
        >
          {tx("تسجيل الدخول", "Log in")}
        </Link>
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center rounded-full bg-ink px-3 py-2 text-xs font-black text-white sm:px-5 sm:text-sm"
        >
          {tx("ابدأ التعلّم", "Start learning")}
        </Link>
      </div>
    );
  async function logout() {
    try {
      await apiMutate("/auth/logout", "POST");
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        setError(true);
        return;
      }
    }
    sessionChanged();
    location.replace("/");
  }
  const link = "block rounded-xl px-4 py-3 hover:bg-sand";
  return (
    <div className="relative" ref={ref}>
      <button
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full border border-ink/10 bg-white p-1 pe-3 text-sm font-black"
      >
        <Avatar user={account} />
        <span className="max-w-16 truncate sm:max-w-40">{account.displayName}</span>
        <span aria-hidden>⌄</span>
      </button>
      {open && (
        <nav
          aria-label={tx("حسابي", "My account")}
          onClick={() => setOpen(false)}
          className="absolute end-0 top-full z-50 mt-2 w-60 rounded-2xl border border-ink/10 bg-white p-2 text-start text-sm font-bold shadow-card"
        >
          {account.roles.includes("STUDENT") && !teachesOnly(account) && (
            <Link className={link} href="/student">
              {tx("دروسي ومواعيدي", "My lessons")}
            </Link>
          )}
          {account.roles.includes("TUTOR") && (
            <Link className={link} href="/tutor">
              {tx("كورساتي وطلابي", "Courses & students")}
            </Link>
          )}
          {account.roles.includes("ADMIN") && (
            <Link className={link} href="/admin">
              {tx("لوحة الإدارة", "Admin dashboard")}
            </Link>
          )}
          <Link className={link} href="/account">
            {tx("الملف الشخصي والأمان", "Profile & security")}
          </Link>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void logout();
            }}
            className={link + " w-full text-start text-rose-700"}
          >
            {tx("تسجيل الخروج", "Sign out")}
          </button>
          {error && <p role="alert">{tx("تعذّر الخروج. حاول مجددًا.", "Sign out failed. Try again.")}</p>}
        </nav>
      )}
    </div>
  );
}

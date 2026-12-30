"use client";
import { useText } from "./ui";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { teachesOnly, useAccount } from "./account";

type Item = { href: string; label: string };

export function MobileMenu({ items, title: customTitle }: { items?: Item[]; title?: string }) {
  const tx = useText();
  const home: Item[] = [
    { href: "/#tutors", label: tx("ابحث عن معلّم", "Find a tutor") },
    { href: "/#groups", label: tx("الكورسات الجماعية", "Group courses") },
    { href: "/#languages", label: tx("اللغات", "Languages") },
    { href: "/#how", label: tx("كيف تعمل المنصة؟", "How it works") },
  ];
  const title = customTitle ?? tx("استكشف مهارات", "Explore Maharat");
  const dialog = useRef<HTMLDialogElement>(null);
  const { account } = useAccount();
  const pathname = usePathname();
  const links = items ?? home;
  return (
    <div className="shrink-0 lg:hidden">
      <button
        type="button"
        aria-label={tx("فتح القائمة", "Open menu")}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="grid h-11 w-11 place-items-center rounded-xl border border-ink/10 bg-white"
      >
        <svg
          aria-hidden
          width="22"
          height="22"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M3 6h18M3 12h18M9 18h12" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        className="mobile-menu text-ink backdrop:bg-ink/50"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="min-h-full p-5">
          <div className="mb-5 flex items-center justify-between border-b border-ink/10 pb-4">
            <h2 className="text-xl font-black">{title}</h2>
            <button
              autoFocus
              aria-label={tx("إغلاق القائمة", "Close menu")}
              className="h-11 w-11 rounded-full bg-sand text-2xl"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </div>
          <nav onClick={() => dialog.current?.close()} className="grid gap-2">
            {links.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className="flex items-center justify-between rounded-xl bg-[#f5f7fa] px-4 py-4 font-bold aria-[current=page]:bg-ink aria-[current=page]:text-white"
              >
                {label}
                <span aria-hidden>←</span>
              </Link>
            ))}
            {!items && !account && (
              <Link href="/login" className="btn">
                {tx("تسجيل الدخول", "Log in")}
              </Link>
            )}
            {items ? (
              !(account && teachesOnly(account)) && (
                <Link href="/" className="p-4 font-bold text-teal">
                  {tx("الصفحة الرئيسية", "Home")}
                </Link>
              )
            ) : (
              !account && (
                <Link
                  className="mt-3 rounded-xl bg-teal p-4 text-center font-bold text-white"
                  href="/register?kind=tutor"
                >
                  {tx("انضم كمعلّم", "Become a tutor")}
                </Link>
              )
            )}
          </nav>
        </div>
      </dialog>
    </div>
  );
}

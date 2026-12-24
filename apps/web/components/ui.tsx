"use client";
import Link from "next/link";
import { createContext, useContext, useRef, type ReactNode } from "react";
import { BrandLogo } from "./brand-logo";
import { Globe2, X, ChevronLeft, ChevronRight } from "lucide-react";
export const Locale = createContext(false);
export function LocaleProvider({ en, children }: { en: boolean; children: ReactNode }) {
  return <Locale.Provider value={en}>{children}</Locale.Provider>;
}
export function useText() {
  const english = useContext(Locale);
  return (ar: string, en: string) => (english ? en : ar);
}
export function Language() {
  const t = useText();
  return (
    <button
      className="locale"
      aria-label={t("Switch to English", "التبديل للعربية")}
      onClick={() => {
        document.cookie = "maharat_locale=" + t("en", "ar") + "; Path=/; Max-Age=31536000; SameSite=Lax";
        location.reload();
      }}
    >
      <Globe2 size={18} />
      {t("EN", "عربي")}
    </button>
  );
}
export function Brand() {
  return (
    <Link href="/" className="brand">
      <BrandLogo />
      <BrandLogo variant="icon" />
    </Link>
  );
}
export function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useText();
  return (
    <>
      <button
        type="button"
        className="btn outline-btn"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        {title}
      </button>
      <dialog className="sheet" aria-label={title} ref={ref}>
        <div className="flex items-center justify-between">
          <strong>{title}</strong>
          <button aria-label={t("إغلاق", "Close")} onClick={() => ref.current?.close()}>
            <X />
          </button>
        </div>
        {children}
        <button className="btn w-full" onClick={() => ref.current?.close()}>
          {t("عرض النتائج", "Show results")}
        </button>
      </dialog>
    </>
  );
}
export function Pager({ page, total, onChange }: { page: number; total: number; onChange: (n: number) => void }) {
  const t = useText();
  if (total < 2) return null;
  return (
    <nav className="pager" aria-label={t("الصفحات", "Pages")}>
      <button disabled={page <= 1} aria-label={t("السابق", "Previous")} onClick={() => onChange(page - 1)}>
        <ChevronLeft />
      </button>
      <b dir="ltr">
        {page} / {total}
      </b>
      <button disabled={page >= total} aria-label={t("التالي", "Next")} onClick={() => onChange(page + 1)}>
        <ChevronRight />
      </button>
    </nav>
  );
}
export function Notice({ error = false, children }: { error?: boolean; children: ReactNode }) {
  return (
    <div className="notice" role={error ? "alert" : "status"}>
      {children}
    </div>
  );
}
export function Skeleton() {
  return (
    <div aria-busy className="grid gap-4 sm:grid-cols-3">
      {[1, 2, 3].map((n) => (
        <div key={n} className="h-44 animate-pulse rounded-2xl bg-slate-100" />
      ))}
    </div>
  );
}

export function DataTable({ children }: { children: ReactNode }) {
  return (
    <div className="data-table">
      <table className="w-full text-start text-sm">{children}</table>
    </div>
  );
}
export function RowActions({ children }: { children: ReactNode }) {
  const t = useText();
  return (
    <details
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>{t("الإجراءات", "Actions")}</summary>
      {children}
    </details>
  );
}

"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useAvailability } from "./use-availability";
import { BadgeCheck, Star } from "lucide-react";
import { formatMoney } from "../lib/api";
import { Avatar } from "./account";
import type { Subject } from "./pricing";
import { Notice, Pager, Sheet, Skeleton, useText } from "./ui";
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Language = { code: string; nameAr: string; nameEn: string };
export type Tutor = {
  userId: string;
  headline: string;
  biography: string;
  currency: string;
  subjects: Subject[];
  introVideoUrl: string | null;
  identityVerified: boolean;
  certified: boolean;
  /** null while lessons on the site are free. */
  pricing: {
    hourlyRateMinor: number;
    trial: { minutes: number; priceMinor: number } | null;
    packages: { id: string; lessons: number; minutes: number; discountPercent: number; priceMinor: number }[];
  } | null;
  averageRating: number | string | null;
  reviewCount: number;
  user: {
    displayName: string;
    avatar: string | null;
    courses: { id: string; title: string; description: string }[];
  };
  languages: { language: Language }[];
};
export function useTutors() {
  const [rows, set] = useState<Tutor[]>([]),
    [status, state] = useState("loading"),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    state("loading");
    fetch(API + "/tutors", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          set(data);
          state("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) state("error");
      });
    return () => controller.abort();
  }, [attempt]);
  const languages = Array.from(
    new Map(rows.flatMap((r) => r.languages.map(({ language: l }) => [l.code, l] as const))).values(),
  );
  return { rows, languages, status, reload: () => retry((n) => n + 1) };
}
const empty = { duration: "", language: "all", q: "", rating: "", sort: "", page: "1", subject: "", price: "", trial: "" };
type Filters = typeof empty;
const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\p{M}ـ]/gu, "");
export function Directory({
  directory,
  base = "/tutors/",
  embedded = false,
}: {
  directory: ReturnType<typeof useTutors>;
  base?: string;
  embedded?: boolean;
}) {
  const { rows, languages, status, reload } = directory;
  const t = useText(),
    [f, set] = useState(empty);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    function read() {
      const params = new URLSearchParams(location.search);
      const next = { ...empty };
      for (const k of Object.keys(empty) as (keyof Filters)[]) next[k] = params.get(k) || empty[k];
      if (!["30", "60", "90"].includes(next.duration)) next.duration = "";
      set(next);
    }
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  function update(patch: Partial<Filters>) {
    const next = { ...f, page: "1", ...patch };
    const url = new URL(location.href);
    for (const k of Object.keys(empty) as (keyof Filters)[])
      next[k] === empty[k] ? url.searchParams.delete(k) : url.searchParams.set(k, next[k]);
    history.replaceState(history.state, "", url);
    set(next);
  }
  const available = useAvailability(rows, f.duration);
  const checking = !!f.duration && available === undefined;
  const words = normalize(f.q.trim()).split(/\s+/);
  const results = rows.filter((r) => {
    if (available && !available.has(r.userId)) return false;
    if (f.language !== "all" && !r.languages.some((l) => l.language.code === f.language)) return false;
    if (f.subject && !r.subjects.some((s) => s.id === f.subject)) return false;
    if (f.trial && !r.pricing?.trial) return false;
    if (f.price) {
      const [currency, most] = f.price.split(":");
      if (!r.pricing || r.currency !== currency || r.pricing.hourlyRateMinor > Number(most) * 100) return false;
    }
    if (
      (f.rating && Number(r.averageRating) < Number(f.rating))
    )
      return false;
    const text = normalize(
      [
        r.user.displayName,
        r.headline,
        ...r.user.courses.map((c) => c.title),
        ...r.subjects.flatMap((s) => [s.nameAr, s.nameEn]),
        ...r.languages.flatMap(({ language: l }) => [l.nameAr, l.nameEn]),
      ].join(" "),
    );
    return words.every((w) => text.includes(w));
  });
  if (f.sort === "rating") results.sort((a,b) => Number(b.averageRating) - Number(a.averageRating));
  if (f.sort === "price") results.sort((a, b) => a.currency.localeCompare(b.currency) || (a.pricing?.hourlyRateMinor ?? 0) - (b.pricing?.hourlyRateMinor ?? 0));
  const subjects = Array.from(new Map(rows.flatMap((r) => r.subjects.map((s) => [s.id, s] as const))).values());
  const priced = rows.some((r) => r.pricing);
  // Limits are offered per currency, because prices in different currencies cannot be compared.
  const limits = Array.from(new Set(rows.filter((r) => r.pricing?.hourlyRateMinor).map((r) => r.currency))).flatMap((currency) => {
    const highest = Math.max(...rows.filter((r) => r.currency === currency).map((r) => r.pricing?.hourlyRateMinor ?? 0)) / 100;
    return [25, 50, 100, 200, 400, 800].filter((n, i, all) => i === 0 || all[i - 1] < highest).map((n) => `${currency}:${n}`);
  });
  const priceLabel = (value: string) => { const [currency, most] = value.split(":"); return t("حتى ", "Up to ") + formatMoney(Number(most) * 100, currency) + t(" / ساعة", " / hour"); };
  const total = Math.ceil(results.length / 6),
    page = Math.max(1, Math.min(total, Math.floor(Number(f.page)) || 1));
  const filters = (
    <div className="filter-fields">
      {subjects.length > 0 && (
        <label>
          {t("التخصص", "Subject")}
          <select value={f.subject} onChange={(e) => update({ subject: e.target.value })}>
            <option value="">{t("كل التخصصات", "All subjects")}</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{t(s.nameAr, s.nameEn)}</option>)}
          </select>
        </label>
      )}
      {priced && (
        <label>
          {t("السعر", "Price")}
          <select value={f.price} onChange={(e) => update({ price: e.target.value })}>
            <option value="">{t("أي سعر", "Any price")}</option>
            {limits.map((value) => <option key={value} value={value}>{priceLabel(value)}</option>)}
          </select>
        </label>
      )}
      {priced && (
        <label>
          {t("درس تجريبي", "Trial lesson")}
          <select value={f.trial} onChange={(e) => update({ trial: e.target.value })}>
            <option value="">{t("الكل", "Any")}</option>
            <option value="1">{t("متوفر", "Available")}</option>
          </select>
        </label>
      )}
      <label>
        {t("اللغة", "Language")}
        <select value={f.language} onChange={(e) => update({ language: e.target.value })}>
          <option value="all">{t("كل اللغات", "All languages")}</option>
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {t(l.nameAr, l.nameEn)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("متاح خلال أسبوعين", "Within 2 weeks")}
        <select value={f.duration} onChange={(e) => update({ duration: e.target.value })}>
          <option value="">{t("أي مدة", "Any duration")}</option>
          {[30, 60, 90].map((n) => (
            <option key={n} value={n}>
              {n} {t("دقيقة", "min")}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("التقييم", "Rating")}
        <select value={f.rating} onChange={(e) => update({ rating: e.target.value })}>
          <option value="">{t("الكل", "Any")}</option>
          <option value="4">4+ ★</option>
          <option value="4.5">4.5+ ★</option>
        </select>
      </label>
      <label>
        {t("الترتيب", "Sort by")}
        <select value={f.sort} onChange={(e) => update({ sort: e.target.value })}>
          <option value="">{t("الافتراضي", "Default")}</option>
          <option value="rating">{t("الأعلى تقييمًا", "Top rated")}</option>
          {priced && <option value="price">{t("الأقل سعرًا", "Lowest price")}</option>}
        </select>
      </label>
    </div>
  );
  const active = (["subject", "price", "trial", "duration", "language", "q", "rating", "sort"] as const).filter(
    (k) => f[k] !== empty[k],
  );
  const lang = languages.find((l) => l.code === f.language);
  return (
    <section ref={root} id="tutors" className={"directory " + (embedded ? "embedded" : "")}>
      <div className={embedded ? "" : "wrap"}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2>{t("استكشف المدرّسين", "Explore tutors")}</h2>
          <span aria-live="polite">
            {status === "ready" &&
              !checking &&
              available !== null &&
              t("عدد النتائج " + results.length, results.length + " results")}
          </span>
        </div>
        <div className="search-tools">
          <label>
            {t("بحث", "Search")}
            <input
              type="search"
              value={f.q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder={t("مدرّس أو كورس أو لغة", "Tutor, course or language")}
            />
          </label>
          <div className="full-filter">{filters}</div>
          <div className="small-filter">
            <Sheet title={t("الفلاتر", "Filters")}>{filters}</Sheet>
          </div>
        </div>
        {active.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {active.map((k) => (
              <button className="chip" key={k} onClick={() => update({ [k]: empty[k] })}>
                {k === "subject"
                  ? t(subjects.find((s) => s.id === f.subject)?.nameAr ?? "تخصص", subjects.find((s) => s.id === f.subject)?.nameEn ?? "Subject")
                  : k === "price"
                    ? priceLabel(f.price)
                    : k === "trial"
                      ? t("درس تجريبي", "Trial lesson")
                      : k === "language" && lang
                  ? t(lang.nameAr, lang.nameEn)
                  : k === "duration"
                    ? f.duration + t(" دقيقة", " min")

                      : k === "rating"
                        ? f.rating + "+ ★"
                        : k === "sort"
                          ? t("ترتيب", "Sort")
                          : f[k]}{" "}
                ×
              </button>
            ))}
            <button className="font-bold text-teal" onClick={() => update(empty)}>
              {t("مسح الكل", "Clear all")}
            </button>
          </div>
        )}
        {status === "loading" || checking ? (
          <Skeleton />
        ) : available === null ? (
          <Notice error>
            {t("تعذّر فحص المواعيد. ", "Could not check availability. ")}
            <button onClick={reload}>{t("إعادة المحاولة", "Retry")}</button>
          </Notice>
        ) : status === "error" ? (
          <Notice error>
            {t("تعذّر تحميل المدرّسين. ", "Could not load tutors. ")}
            <button onClick={reload}>{t("إعادة المحاولة", "Retry")}</button>
          </Notice>
        ) : !results.length ? (
          <Notice>{t("مفيش نتائج مطابقة. جرّب تغيير الفلاتر.", "No matches. Try changing the filters.")}</Notice>
        ) : (
          <div className="tutor-grid">
            {results.slice((page - 1) * 6, page * 6).map((r) => (
              <article className="card" key={r.userId}>
                <div className="flex items-center gap-4">
                  <Avatar user={r.user} size="w-20 h-20 text-2xl" />
                  <div className="min-w-0">
                    <h3>
                      <bdi>{r.user.displayName}</bdi>
                      {r.identityVerified && <BadgeCheck size={18} className="ms-1 inline text-teal" aria-label={t("هوية موثّقة", "Identity verified")} />}
                    </h3>
                    <span className="flex gap-1 items-center text-sm">
                      {r.reviewCount > 0 && r.averageRating != null ? (
                        <>
                          <Star size={18} fill="var(--warm)" stroke="var(--warning)" />
                          {Number(r.averageRating).toFixed(1)} ({r.reviewCount})
                        </>
                      ) : (
                        t("بدون تقييمات", "No reviews yet")
                      )}
                    </span>
                  </div>
                </div>
                <p dir="auto">{r.headline || r.biography}</p>
                <strong className="text-teal text-sm">
                  {r.languages.map(({ language: l }) => t(l.nameAr, l.nameEn)).join(" · ")}
                </strong>
                {r.subjects.length > 0 && <small>{r.subjects.slice(0, 4).map((s) => t(s.nameAr, s.nameEn)).join(" · ")}</small>}
                <div className="flex flex-wrap gap-2">
                  {r.user.courses.slice(0, 2).map((c) => (
                    <Link className="chip" key={c.id} href={base + r.userId + "?course=" + c.id + "#booking"}>
                      {c.title}
                    </Link>
                  ))}
                  {r.user.courses.length > 2 && (
                    <Sheet title={t("كل الكورسات", "All courses")}>
                      <div className="grid gap-2 my-4">
                        {r.user.courses.map((c) => (
                          <Link
                            className="chip"
                            key={c.id}
                            href={base + r.userId + "?course=" + c.id + "#booking"}
                          >
                            {c.title}
                          </Link>
                        ))}
                      </div>
                    </Sheet>
                  )}
                </div>
                <div className="rate">
                  {r.pricing?.hourlyRateMinor ? <><b>{formatMoney(r.pricing.hourlyRateMinor, r.currency)}</b> / {t("ساعة", "hour")}</> : t("مجاني", "Free")}
                  {r.pricing?.trial && <span className="chip ms-2">{t("تجربة ", "Trial ")}{r.pricing.trial.priceMinor ? formatMoney(r.pricing.trial.priceMinor, r.currency) : t("مجانية", "free")}</span>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link className="btn outline-btn" href={base + r.userId}>
                    {t("عرض الملف", "View profile")}
                  </Link>
                  <Link className="btn" href={base + r.userId + "#booking"}>
                    {t("احجز درسًا", "Book lesson")}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
        <Pager
          total={total}
          page={page}
          onChange={(n) => {
            update({ page: String(n) });
            root.current?.scrollIntoView();
          }}
        />
      </div>
    </section>
  );
}

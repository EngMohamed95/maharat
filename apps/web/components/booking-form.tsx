"use client";

import { useText } from "./ui";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useAccount, Avatar } from "./account";
import { zoneLabel } from "../lib/regions";
import { API_URL, ApiError, apiGet, apiMutate, formatMoney } from "../lib/api";
import { explain } from "../lib/platform";
import { IntroVideo } from "./admin-platform";
import type { OwnedPackage } from "./invoices";
import type { Tutor } from "./tutor-explorer";

const API = API_URL;
const choice =
  "rounded-xl border border-ink/15 px-3 py-2 text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white hover:border-teal";

/** directory: the tutor list to go back to ("/#tutors" publicly, "/student/book" inside the student dashboard). */
export function BookingForm({
  id,
  initialCourse,
  directory = "/#tutors",
}: {
  id: string;
  initialCourse?: string;
  directory?: string;
}) {
  const tx = useText();

  const locale = tx("ar-EG", "en-GB");
  const day = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const dateOf = (iso: string) => day.format(new Date(iso));
  const [jump, showJump] = useState(false);
  const { account } = useAccount();
  const [courseId, setCourseId] = useState(initialCourse || "");
  const back = "?tutor=" + encodeURIComponent(id) + (courseId ? "&course=" + encodeURIComponent(courseId) : "");
  const router = useRouter();
  const [tutors, setTutors] = useState<Tutor[]>();
  const [duration, setDuration] = useState(60);
  const [slots, setSlots] = useState<string[]>();
  const [selectedDay, setDay] = useState("");
  const [start, setStart] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [refresh, reload] = useState(0);
  // "regular", "trial", or the id of a package the student owns.
  const [mode, setMode] = useState("regular");
  const [coupon, setCoupon] = useState("");
  const [owned, setOwned] = useState<OwnedPackage[]>([]);
  const student = account?.roles.includes("STUDENT") ?? false;
  useEffect(() => {
    if (!student) return;
    apiGet<OwnedPackage[]>("/market/my-packages").then((rows) => setOwned(rows.filter((row) => row.tutorId === id && row.lessonsLeft > 0)), () => {});
  }, [student, id]);
  const tutor = tutors?.find((t) => t.userId === id);
  const course = tutor?.user.courses.find((c) => c.id === courseId);
  const pricing = tutor?.pricing;
  const pack = owned.find((row) => row.id === mode);
  const trial = mode === "trial" ? pricing?.trial : null;
  const priceMinor = pack || !pricing ? 0 : trial ? trial.priceMinor : Math.round((pricing.hourlyRateMinor * duration) / 60);
  const fixedLength = !!pack || !!trial;
  function choose(next: string, minutes?: number) {
    setMode(next);
    setMessage("");
    if (minutes && minutes !== duration) {
      setStart("");
      setDuration(minutes);
    }
  }
  async function buy(packageId: string, expectedPriceMinor: number) {
    setSending(true);
    setMessage("");
    try {
      const { checkoutId } = await apiMutate<{ checkoutId: string }>("/market/packages/" + packageId + "/buy", "POST", { expectedPriceMinor, ...(coupon.trim() ? { coupon: coupon.trim() } : {}) });
      router.push("/pay/" + checkoutId);
    } catch (problem) {
      setMessage(problem instanceof ApiError && problem.status === 401 ? tx("سجّل الدخول أو أنشئ حساب طالب أولًا.", "Sign in or create a student account first.") : explain(problem));
    } finally {
      setSending(false);
    }
  }
  const enabledDays = new Set(slots?.map(dateOf));
  const days = Array.from(
    new Set([
      ...Array.from({ length: 14 }, (_, i) => dateOf(new Date(Date.now() + i * 86400000).toISOString())),
      ...enabledDays,
    ]),
  );
  const retry = () => {
    setError("");
    reload((n) => n + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    fetch(API + "/tutors", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows: Tutor[] = await r.json();
        setTutors(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(tx("تعذّر تحميل المعلّمين.", "Unable to load tutors."));
      });
    return () => controller.abort();
  }, [refresh]);

  const valid = Boolean(tutor);
  useEffect(() => {
    const el = document.getElementById("booking");
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      showJump(!entry.isIntersecting && entry.boundingClientRect.top > 0),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [valid]);
  useEffect(() => {
    if (valid && location.hash === "#booking") {
      document.getElementById("booking")?.scrollIntoView({ block: "start" });
    }
  }, [valid]);
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    setSlots(undefined);
    setStart("");
    setError("");
    fetch(API + "/tutors/" + id + "/slots?duration=" + duration, { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows: string[] = await r.json();
        if (controller.signal.aborted) return;
        setSlots(rows);
        setDay(rows.length ? dateOf(rows[0]) : "");
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(tx("تعذّر تحميل المواعيد.", "Unable to load times."));
      });
    return () => controller.abort();
  }, [id, valid, duration, refresh]);

  async function book(event: FormEvent) {
    event.preventDefault();
    if ((courseId && !course) || !start || sending || !slots?.includes(start)) return;
    setSending(true);
    setMessage("");
    try {
      const csrf = await fetch(API + "/auth/csrf", { credentials: "include" }).then((r) => r.json());
      const result = await fetch(API + "/bookings", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-csrf-token": csrf.csrfToken },
        body: JSON.stringify({
          tutorId: id,
          courseId: course?.id,
          type: trial ? "TRIAL" : "REGULAR",
          ...(pack ? { studentPackageId: pack.id } : { expectedPriceMinor: priceMinor }),
          ...(priceMinor && coupon.trim() ? { coupon: coupon.trim() } : {}),
          startsAt: start,
          endsAt: new Date(Date.parse(start) + duration * 60000).toISOString(),
        }),
      });
      if (result.status === 401) {
        setMessage(
          tx("سجّل الدخول أو أنشئ حساب طالب لإتمام الحجز.", "Sign in or create a student account to book."),
        );
        return;
      }
      if (result.status === 403) {
        setMessage(tx("الحجز متاح بحساب طالب.", "A student account is required."));
        return;
      }
      const answer = await result.json().catch(() => null);
      if (result.status === 412) {
        setMessage(explain(new ApiError(412, answer?.message ?? "")));
        retry();
        return;
      }
      // Coupon, trial and package problems have their own explanation; anything else means the slot is gone.
      const reason = explain(new ApiError(result.status, answer?.message ?? ""));
      if ((result.status === 409 || result.status === 400 || result.status === 503) && reason !== explain(null) && reason !== explain(new ApiError(400, ""))) {
        setMessage(reason);
        return;
      }
      if (result.status === 409) {
        setMessage(tx("الموعد يتعارض مع حجز قائم. اختر موعدًا آخر.", "Time already booked. Choose another slot."));
        retry();
        return;
      }
      if (!result.ok) throw Error();
      setStart("");
      router.push(answer.checkoutId ? "/pay/" + answer.checkoutId : "/lessons/" + answer.id + "?confirmed=1");
    } catch {
      setMessage(
        tx(
          "تعذّر تأكيد الحجز. راجع حجوزاتك قبل إعادة المحاولة.",
          "Could not confirm. Check your bookings before retrying.",
        ),
      );
    } finally {
      setSending(false);
    }
  }

  if (!tutor)
    return (
      <div className="rounded-3xl bg-white p-8">
        {error || (tutors ? tx("المعلّم غير متاح حاليًا.", "Tutor unavailable.") : tx("جارٍ التحميل…", "Loading…"))}
        {error && (
          <button className={choice} onClick={retry}>
            {tx("إعادة المحاولة", "Retry")}
          </button>
        )}
        <Link className="mt-4 block text-teal" href={directory}>
          {tx("دليل المعلّمين", "Tutor directory")}
        </Link>
      </div>
    );

  return (
    <div className="profile-layout">
      <article className="min-w-0 overflow-hidden rounded-[2rem] bg-white shadow-card">
        <div className="bg-teal p-8 text-white">
          <Avatar user={tutor.user} size="h-20 w-20 text-4xl ring-2 ring-white/40" />
          <h1 className="mt-6 break-words text-3xl font-black">{tutor.user.displayName}</h1>
          <p className="mt-3">
            {tutor.reviewCount > 0 && tutor.averageRating != null
              ? "★ " + tutor.averageRating + " · " + tutor.reviewCount + tx(" تقييمًا", " reviews")
              : tx("بدون تقييمات", "No reviews yet")}
          </p>
        </div>
        <div className="space-y-4 break-words p-7">
          <h2 className="text-xl font-bold" dir="auto">
            {tutor.headline}
          </h2>
          <p className="font-bold text-teal">
            {tutor.languages.map((l) => tx(l.language.nameAr, l.language.nameEn)).join(" · ")}
          </p>
          <h3>{tx("عن المدرّس", "About the tutor")}</h3>
          <p dir="auto" className="whitespace-pre-line leading-8">
            {tutor.biography}
          </p>
          {(tutor.identityVerified || tutor.certified) && (
            <p className="flex flex-wrap gap-2 text-sm font-bold text-teal">
              {tutor.identityVerified && <span className="chip">✓ {tx("هوية موثّقة", "Identity verified")}</span>}
              {tutor.certified && <span className="chip">✓ {tx("شهادات معتمدة", "Certificates verified")}</span>}
            </p>
          )}
          {tutor.subjects.length > 0 && <p>{tutor.subjects.map((s) => tx(s.nameAr, s.nameEn)).join(" · ")}</p>}
          {tutor.introVideoUrl && <IntroVideo url={tutor.introVideoUrl} name={tutor.user.displayName} />}
          <p className="font-black">
            {pricing?.hourlyRateMinor ? formatMoney(pricing.hourlyRateMinor, tutor.currency) + tx(" / ساعة", " / hour") : tx("دروس مجانية", "Free lessons")}
          </p>
          {student && account?.id !== id && <Link className="inline-block font-bold text-teal" href={"/student/messages?with=" + id}>{tx("راسل المعلّم", "Message the tutor")}</Link>}
          {pricing && pricing.packages.length > 0 && (
            <div>
              <h3 className="font-black">{tx("باقات موفّرة", "Packages")}</h3>
              <ul className="divide-y divide-ink/10">
                {pricing.packages.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span><b>{tx(`${row.lessons} دروس × ${row.minutes} دقيقة`, `${row.lessons} lessons × ${row.minutes} min`)}</b><br />{formatMoney(row.priceMinor, tutor.currency)}{row.discountPercent > 0 && ` (−${row.discountPercent}%)`}</span>
                    <button type="button" className={choice} disabled={sending || account?.id === id} onClick={() => buy(row.id, row.priceMinor)}>{tx("شراء الباقة", "Buy package")}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </article>
      <a href="#booking" hidden={!jump} className="btn book-jump">
        {tx("اختار موعد الدرس", "Choose a time")}
      </a>
      <form id="booking" onSubmit={book} className="min-w-0 rounded-[2rem] bg-white p-5 shadow-card sm:p-8">
        <fieldset disabled={sending} className="min-w-0 space-y-5">
          <legend className="max-w-full break-words text-2xl font-black">
            {tx("احجز درسًا مع ", "Book with ")}
            {tutor.user.displayName}
          </legend>
          {tutor.user.courses.length > 0 && (
            <div className="grid gap-2">
              <label className="font-bold" htmlFor="course">
                {tx("اختار الكورس أو درس فردي", "Choose a course or private lesson")}
              </label>
              <select
                className="min-w-0 w-full rounded-xl border bg-white p-3"
                id="course"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setMessage("");
                }}
              >
                <option value="">{tx("درس فردي بدون كورس", "Private lesson without a course")}</option>
                {tutor.user.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              {course && (
                <p className="whitespace-pre-wrap break-words rounded-xl bg-sand p-4 text-sm leading-6">
                  {course.description || course.title}
                  {tx(
                    " · تأكيد الحجز يضيف الكورس لحسابك.", " · Booking adds this course to your account.",
                  )}
                </p>
              )}
            </div>
          )}
          {courseId && !course && (
            <button type="button" onClick={() => setCourseId("")}>
              {tx("الكورس غير متاح. اختار درس فردي", "Course unavailable. Choose a private lesson")}
            </button>
          )}

          {(pricing?.trial || owned.length > 0) && (
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx("نوع الحجز", "Booking type")}>
              <button type="button" className={choice} aria-pressed={mode === "regular"} onClick={() => choose("regular")}>{tx("درس عادي", "Regular lesson")}</button>
              {pricing?.trial && <button type="button" className={choice} aria-pressed={mode === "trial"} onClick={() => choose("trial", pricing.trial!.minutes)}>{tx("درس تجريبي", "Trial lesson")} · {pricing.trial.priceMinor ? formatMoney(pricing.trial.priceMinor, tutor.currency) : tx("مجاني", "free")}</button>}
              {owned.map((row) => <button key={row.id} type="button" className={choice} aria-pressed={mode === row.id} onClick={() => choose(row.id, row.minutes)}>{tx("من باقتي", "From my package")} ({row.lessonsLeft} {tx("متبقٍ", "left")})</button>)}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {(fixedLength ? [duration] : [30, 60, 90]).map((n) => (
              <button
                type="button"
                key={n}
                className={choice}
                aria-pressed={duration === n}
                onClick={() => {
                  if (n !== duration) {
                    setStart("");
                    setDuration(n);
                    setMessage("");
                  }
                }}
              >
                {n}
                {tx(" دقيقة", " min")}
              </button>
            ))}
          </div>
          <p className="text-sm font-bold text-teal">
            {tx("المتاح خلال أسبوعين · ", "Next two weeks · ") + zoneLabel()}
          </p>
          {error ? (
            <button type="button" className={choice} onClick={retry}>
              {error}
              {tx(" حاول مجددًا", " Try again")}
            </button>
          ) : !slots ? (
            <p>{tx("جارٍ تحميل المواعيد…", "Loading times…")}</p>
          ) : !slots.length ? (
            <p>{tx("لا توجد مواعيد متاحة لهذه المدة.", "No times available for this duration.")}</p>
          ) : (
            <>
              <div className="days" aria-label={tx("أيام الحجز", "Booking dates")}>
                {days.map((d) => (
                  <button
                    type="button"
                    key={d}
                    disabled={!enabledDays.has(d)}
                    className={choice}
                    aria-pressed={d === selectedDay}
                    onClick={() => {
                      setDay(d);
                      setStart("");
                      setMessage("");
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div className="slot-grid border-t pt-4">
                {slots
                  .filter((s) => dateOf(s) === selectedDay)
                  .map((s) => (
                    <button
                      type="button"
                      key={s}
                      className={choice}
                      aria-pressed={start === s}
                      onClick={() => {
                        setStart(s);
                        setMessage("");
                      }}
                    >
                      {time.format(new Date(s))}
                    </button>
                  ))}
              </div>
            </>
          )}
          <div className="summary" aria-live="polite">
            <strong>
              {tutor.user.displayName} · {duration} {tx("دقيقة", "min")}
            </strong>
            {start && (
              <p>
                {dateOf(start)} · {time.format(new Date(start))} ({zoneLabel()})
              </p>
            )}
            <p className="flex flex-wrap justify-between gap-2 font-bold">
              {pack ? tx(`من رصيد الباقة (يتبقى ${pack.lessonsLeft - 1})`, `From your package (${pack.lessonsLeft - 1} left after)`) : priceMinor ? <><span>{tx("السعر", "Price")}</span><span>{formatMoney(priceMinor, tutor.currency)}</span></> : tx("الحجز مجاني", "Free booking")}
            </p>
          </div>
          {pricing && !pack && (priceMinor > 0 || pricing.packages.length > 0) && (
            <label className="block text-sm font-bold">{tx("كود خصم (اختياري)", "Discount code (optional)")}<input dir="ltr" className="mt-1 block w-full rounded-xl border p-3" maxLength={40} value={coupon} onChange={(e) => setCoupon(e.target.value)} /></label>
          )}
          <button
            disabled={
              !start ||
              sending ||
              Boolean(courseId && !course) ||
              Boolean(account && (!account.roles.includes("STUDENT") || account.id === id))
            }
            className="w-full rounded-xl bg-coral p-4 font-black text-white disabled:opacity-50"
          >
            {sending ? tx("جارٍ التأكيد…", "Confirming…") : priceMinor ? tx("متابعة للدفع", "Continue to payment") : tx("تأكيد الحجز", "Confirm booking")}
          </button>
        </fieldset>
        <p role="status" className="mt-4 font-bold">
          {message}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-4 text-sm font-bold text-teal">
          {account === null && (
            <>
              <Link href={"/login" + back}>{tx("تسجيل الدخول", "Log in")}</Link>
              <Link href={"/register" + back}>{tx("حساب جديد", "Create account")}</Link>
            </>
          )}
          {account &&
            (account.id === id ? (
              <Link href="/tutor">{tx("إدارة كورساتي", "Manage courses")}</Link>
            ) : account.roles.includes("STUDENT") ? (
              <Link href="/student">{tx("حجوزاتي", "My bookings")}</Link>
            ) : (
              tx("الحجز متاح للطلاب فقط", "Students only")
            ))}
        </div>
      </form>
    </div>
  );
}

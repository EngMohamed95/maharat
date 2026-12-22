"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
export type Tutor = { userId: string; headline: string; biography: string; hourlyRateMinor: number; currency: string; averageRating: string | number | null; reviewCount: number; user: { displayName: string; avatar:string|null; courses:{id:string;title:string;description:string}[] }; languages: { language: { code: string; nameAr: string } }[] };

function CourseList({tutor,base}:{tutor:Tutor; base:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const {courses,displayName}=tutor.user;
  if(courses.length<=2) return null;
  return <>
    <button type="button" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}
      className="absolute bottom-3 left-3 rounded-full bg-white px-4 py-2.5 text-xs font-bold text-ink shadow-sm hover:bg-sand">
      كل الكورسات ({courses.length})
    </button>
    <dialog ref={dialog} aria-label={"كورسات "+displayName}
      className="m-auto max-h-[80dvh] w-[min(92vw,28rem)] rounded-3xl bg-white text-ink backdrop:bg-ink/50"
      onClick={event=>{if(event.target===event.currentTarget) dialog.current?.close();}}>
      <div className="p-5 pt-0">
        <div className="sticky top-0 flex items-center justify-between gap-3 bg-white py-4">
          <h3 className="text-lg font-bold">كورسات {displayName}</h3>
          <button autoFocus type="button" aria-label="إغلاق الكورسات" onClick={()=>dialog.current?.close()} className="h-11 w-11 shrink-0 rounded-full bg-sand text-xl">×</button>
        </div>
        <ul className="grid gap-2">
          {courses.map(course=><li key={course.id} className="min-w-0">
            <Link href={base+tutor.userId+"?course="+course.id+"#booking"} onClick={()=>dialog.current?.close()}
              className="flex items-center justify-between gap-2 rounded-xl bg-sand p-3 text-sm font-bold hover:text-teal">
              <bdi className="min-w-0">{course.title}</bdi><span aria-hidden>←</span>
            </Link>
          </li>)}
        </ul>
      </div>
    </dialog>
  </>;
}

/** base: where tutor links point ("/tutors/" publicly, "/student/book/" inside the student dashboard). */
export function TutorExplorer({ base = "/tutors/", embedded = false }: { base?: string; embedded?: boolean } = {}) {
  const [tutors, setTutors] = useState<Tutor[]>([]);
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("all");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const syncLanguage = () => setLanguage(new URLSearchParams(location.search).get("language") || "all");
    syncLanguage();
    window.addEventListener("popstate", syncLanguage);
    fetch(`${API_URL}/tutors`)
      .then((response) => {
        if (!response.ok) throw new Error(`Tutor list failed: ${response.status}`);
        return response.json() as Promise<Tutor[]>;
      })
      .then((rows) => setTutors(rows))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
    return () => window.removeEventListener("popstate", syncLanguage);
  }, []);
  const filtered = useMemo(() => {
    const normalize = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}|ـ/gu, "");
    const words = normalize(query.trim()).split(/\s+/);
    return tutors.filter(tutor => {
      if (language !== "all" && !tutor.languages.some(entry => entry.language.code === language)) return false;
      const text = normalize([tutor.user.displayName, tutor.headline, ...tutor.user.courses.map(c=>c.title), ...tutor.languages.map(l => l.language.nameAr)].join(" "));
      return words.every(word => text.includes(word));
    });
  }, [tutors, query, language]);

  return <section id="tutors" className={embedded ? "" : "scroll-mt-16 mx-auto max-w-6xl px-5 py-20 sm:px-8"}><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-black text-coral">معلّمون تم التحقق منهم</p><h2 className="mt-2 text-3xl font-black sm:text-4xl">تعلّم مع شخص يفهم هدفك</h2></div><div className="flex items-center gap-4 text-sm font-bold text-teal">
    {!loading && !failed && <span aria-live="polite">عدد المعلّمين: {filtered.length}</span>}
    {(query || language !== "all") && <button type="button" className="rounded-full border border-teal/30 px-4 py-2" onClick={()=>{
      setQuery(""); setLanguage("all");
      const url=new URL(location.href);
      url.searchParams.delete("language");
      window.history.replaceState(null,"",url.pathname+url.search+"#tutors");
    }}>عرض الكل</button>}
  </div></div><div className="mt-8 grid gap-3 rounded-3xl bg-white p-4 shadow-card sm:grid-cols-[1fr_220px]"><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="بحث" placeholder="ابحث بالمعلّم أو الكورس أو اللغة" className="min-w-0 rounded-2xl bg-[#f6f7f9] px-5 py-4 outline-none focus:ring-2 focus:ring-teal/30"/><select aria-label="تصفية حسب اللغة" value={language} onChange={(event) => setLanguage(event.target.value)} className="rounded-2xl bg-[#f6f7f9] px-5 py-4 font-bold"><option value="all">كل اللغات</option><option value="en">الإنجليزية</option><option value="ar">العربية</option><option value="fr">الفرنسية</option><option value="de">الألمانية</option><option value="es">الإسبانية</option></select></div>{loading ? <div className="mt-8 rounded-3xl bg-white p-8 text-center text-ink/45">جارٍ تحميل المعلّمين من قاعدة البيانات…</div> : failed ? <div className="mt-8 rounded-3xl bg-rose-50 p-8 text-center font-bold text-rose-700">تعذر تحميل المعلّمين الآن. تأكد من تشغيل خادم الـAPI ثم أعد تحميل الصفحة.</div> :<div className="mt-6 grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">{filtered.length ? filtered.map((tutor, index) => <article key={tutor.userId} dir="rtl" className="group flex min-w-0 flex-col break-words rounded-[2rem] bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-card"><div className={`relative h-52 overflow-hidden rounded-[1.5rem] ${index % 2 ? "bg-teal" : "bg-ink"}`}><div className="absolute -top-10 right-12 h-52 w-52 rotate-45 rounded-[4rem] border-[20px] border-white/10"/><div className="absolute -bottom-10 -left-6 h-44 w-44 rounded-full bg-white/10"/>{tutor.user.avatar?<img src={tutor.user.avatar} alt="" className="relative h-full w-full object-cover"/>:<div className="grid h-full place-items-center text-7xl font-black text-white/90">{tutor.user.displayName.at(0)}</div>}<span className="absolute right-4 top-4 rounded-full bg-white px-3 py-1 text-xs font-black text-ink">★ {tutor.averageRating ?? "جديد"}</span><CourseList tutor={tutor} base={base}/></div><div className="pt-4"><div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><h3 className="min-w-0 text-xl font-black"><Link href={base + tutor.userId}>{tutor.user.displayName}</Link></h3><p className="whitespace-nowrap font-black text-coral"><bdi dir="ltr">{(tutor.hourlyRateMinor / 100).toFixed(0)} {tutor.currency}</bdi><span className="text-xs text-ink/40"> / ساعة</span></p></div><p className="mt-2 line-clamp-2 text-sm leading-6 text-ink/55">{tutor.headline}</p>
    <div className="mt-3 flex flex-wrap gap-2">{tutor.user.courses.slice(0,2).map(c=><Link key={c.id} href={base+tutor.userId+"?course="+c.id+"#booking"} className="max-w-full rounded-xl bg-sand px-3 py-2 text-xs font-bold hover:text-teal">{c.title}</Link>)}</div><div className="mt-3 flex items-center justify-between border-t border-ink/10 pt-3 text-xs"><span className="font-bold text-teal">{tutor.languages.map((entry) => entry.language.nameAr).join("، ")}</span><span className="text-ink/40">{tutor.reviewCount} تقييمًا</span></div></div><div className="flex items-center justify-between gap-2 pt-3 text-sm font-bold">
    <Link href={base + tutor.userId} className="text-teal">الملف والمواعيد</Link>
    <Link href={base + tutor.userId + "#booking"} className="rounded-full bg-ink px-5 py-3 text-white hover:bg-teal">احجز درسًا</Link>
  </div></article>) : <div className="col-span-full rounded-3xl bg-white p-8 text-center text-ink/45">لا توجد نتائج مطابقة. جرّب بحثًا آخر.</div>}</div>}</section>;
}

"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useAccount, Avatar } from "./account";
import type { Tutor } from "./tutor-explorer";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const day = new Intl.DateTimeFormat("ar-EG", { weekday:"short", day:"numeric", month:"short", timeZone:"Africa/Cairo" });
const time = new Intl.DateTimeFormat("ar-EG", { hour:"numeric", minute:"2-digit", timeZone:"Africa/Cairo" });
const choice = "rounded-xl border border-ink/15 px-3 py-2 text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white hover:border-teal";
const dateOf = (iso:string) => day.format(new Date(iso));

/** directory: the tutor list to go back to ("/#tutors" publicly, "/student/book" inside the student dashboard). */
export function BookingForm({id,initialCourse,directory="/#tutors"}:{id:string;initialCourse?:string;directory?:string}) {
  const {account}=useAccount();
  const [courseId,setCourseId]=useState(initialCourse || "");
  const back="?tutor="+encodeURIComponent(id)+(courseId?"&course="+encodeURIComponent(courseId):"");
  const router = useRouter();
  const [tutors,setTutors] = useState<Tutor[]>();
  const [duration,setDuration] = useState(60);
  const [slots,setSlots] = useState<string[]>();
  const [selectedDay,setDay] = useState("");
  const [start,setStart] = useState("");
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const [sending,setSending] = useState(false);
  const [refresh,reload] = useState(0);
  const tutor = tutors?.find(t => t.userId === id);
  const course=tutor?.user.courses.find(c=>c.id===courseId);
  const days = Array.from(new Set(slots?.map(dateOf)));
  const retry = () => { setError(""); reload(n=>n+1); };

  useEffect(()=>{
    const controller = new AbortController();
    fetch(API+"/tutors",{signal:controller.signal}).then(async r=>{
      if(!r.ok) throw Error();
      const rows:Tutor[] = await r.json();
      setTutors(rows);
    }).catch(()=>{ if(!controller.signal.aborted) setError("تعذّر تحميل المعلّمين."); });
    return ()=>controller.abort();
  },[refresh]);

  const valid = Boolean(tutor);
  useEffect(() => {
    if (valid && location.hash === "#booking") {
      document.getElementById("booking")?.scrollIntoView({ block: "start" });
    }
  }, [valid]);
  useEffect(()=>{
    if(!valid) return;
    const controller = new AbortController();
    setSlots(undefined);
    setStart("");
    setError("");
    fetch(API+"/tutors/"+id+"/slots?duration="+duration,{signal:controller.signal,cache:"no-store"})
      .then(async r=>{
        if(!r.ok) throw Error();
        const rows:string[] = await r.json();
        if(controller.signal.aborted) return;
        setSlots(rows);
        setDay(rows.length ? dateOf(rows[0]) : "");
      }).catch(()=>{ if(!controller.signal.aborted) setError("تعذّر تحميل المواعيد."); });
    return ()=>controller.abort();
  },[id,valid,duration,refresh]);

  async function book(event:FormEvent) {
    event.preventDefault();
    if((courseId && !course) || !start || sending || !slots?.includes(start)) return;
    setSending(true);
    setMessage("");
    try {
      const csrf = await fetch(API+"/auth/csrf",{credentials:"include"}).then(r=>r.json());
      const result = await fetch(API+"/bookings",{
        method:"POST", credentials:"include",
        headers:{"content-type":"application/json","x-csrf-token":csrf.csrfToken},
        body:JSON.stringify({ tutorId:id, courseId:course?.id, type:"REGULAR", startsAt:start, endsAt:new Date(Date.parse(start)+duration*60000).toISOString() }),
      });
      if(result.status===401) { setMessage("سجّل الدخول أو أنشئ حساب طالب لإتمام الحجز."); return; }
      if(result.status===403) { setMessage("الحجز متاح بحساب طالب."); return; }
      if(result.status===409) { setMessage("الموعد يتعارض مع حجز قائم. اختر موعدًا آخر."); retry(); return; }
      if(!result.ok) throw Error();
      const booking = await result.json();
      setStart("");
      router.push("/lessons/"+booking.id+"?confirmed=1");
    } catch { setMessage("تعذّر تأكيد الحجز. راجع حجوزاتك قبل إعادة المحاولة."); }
    finally { setSending(false); }
  }

  if(!tutor) return <div className="rounded-3xl bg-white p-8">{error || (tutors ? "المعلّم غير متاح حاليًا." : "جارٍ التحميل…")}
    {error && <button className={choice} onClick={retry}>إعادة المحاولة</button>}
    <Link className="mt-4 block text-teal" href={directory}>دليل المعلّمين</Link></div>;

  return <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
    <article className="min-w-0 overflow-hidden rounded-[2rem] bg-white shadow-card">
      <div className="bg-teal p-8 text-white">
        <Avatar user={tutor.user} size="h-20 w-20 text-4xl ring-2 ring-white/40"/>
        <h1 className="mt-6 break-words text-3xl font-black">{tutor.user.displayName}</h1>
        <p className="mt-3">★ {tutor.averageRating ?? "جديد"} · {tutor.reviewCount} تقييمًا</p>
      </div>
      <div className="space-y-4 break-words p-7">
        <h2 className="text-xl font-bold" dir="auto">{tutor.headline}</h2>
        <p className="font-bold text-teal">{tutor.languages.map(l=>l.language.nameAr).join(" · ")}</p>
        <p dir="auto" className="whitespace-pre-line leading-8">{tutor.biography}</p>
        <p className="font-black">{tutor.hourlyRateMinor/100} {tutor.currency} / ساعة</p>
      </div>
    </article>
    <form id="booking" onSubmit={book} className="min-w-0 rounded-[2rem] bg-white p-5 shadow-card sm:p-8">
      <fieldset disabled={sending} className="min-w-0 space-y-5">
        <legend className="max-w-full break-words text-2xl font-black">احجز درسًا مع {tutor.user.displayName}</legend>
        {tutor.user.courses.length>0 && <div className="grid gap-2">
          <label className="font-bold" htmlFor="course">اختار الكورس أو درس فردي</label>
          <select className="min-w-0 w-full rounded-xl border bg-white p-3" id="course" value={courseId} onChange={e=>{setCourseId(e.target.value);setMessage("");}}>
            <option value="">درس فردي بدون كورس</option>
            {tutor.user.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {course && <p className="whitespace-pre-wrap break-words rounded-xl bg-sand p-4 text-sm leading-6">{course.description || course.title} · تأكيد الحجز يضيف الكورس لحسابك. السعر للدرس الحالي فقط.</p>}
        </div>}
        {courseId && !course && <button type="button" onClick={()=>setCourseId("")}>الكورس غير متاح. اختار درس فردي</button>}

        <div className="flex flex-wrap gap-2">{[30,60,90].map(n=><button type="button" key={n} className={choice} aria-pressed={duration===n} onClick={()=>{if(n!==duration){setStart("");setDuration(n);setMessage("");}}}>{n} دقيقة</button>)}</div>
        <p className="text-sm font-bold text-teal">المتاح خلال أسبوعين · بتوقيت القاهرة</p>
        {error ? <button type="button" className={choice} onClick={retry}>{error} حاول مجددًا</button> :
          !slots ? <p>جارٍ تحميل المواعيد…</p> : !slots.length ? <p>لا توجد مواعيد متاحة لهذه المدة.</p> :
          <>
            <div className="flex flex-wrap gap-2">{days.map(d=><button type="button" key={d} className={choice} aria-pressed={d===selectedDay} onClick={()=>{setDay(d);setStart("");setMessage("");}}>{d}</button>)}</div>
            <div className="grid grid-cols-3 gap-2 border-t pt-4 sm:grid-cols-4">{slots.filter(s=>dateOf(s)===selectedDay).map(s=><button type="button" key={s} className={choice} aria-pressed={start===s} onClick={()=>{setStart(s);setMessage("");}}>{time.format(new Date(s))}</button>)}</div>
          </>}
        <p className="flex flex-wrap justify-between gap-2 rounded-xl bg-sand p-4 font-bold"><span>الإجمالي · دفع تجريبي</span><b dir="ltr">{(Math.round(tutor.hourlyRateMinor*duration/60)/100).toFixed(2)} {tutor.currency}</b></p>
        <button disabled={!start || sending || Boolean(courseId && !course) || Boolean(account && (!account.roles.includes("STUDENT") || account.id===id))} className="w-full rounded-xl bg-coral p-4 font-black text-white disabled:opacity-50">{sending?"جارٍ التأكيد…":"تأكيد الحجز"}</button>
      </fieldset>
      <p role="status" className="mt-4 font-bold">{message}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-4 text-sm font-bold text-teal">
        {account===null && <><Link href={"/login"+back}>تسجيل الدخول</Link><Link href={"/register"+back}>حساب جديد</Link></>}
        {account && (account.id===id ? <Link href="/tutor">إدارة كورساتي</Link> : account.roles.includes("STUDENT") ? <Link href="/student">حجوزاتي</Link> : "الحجز متاح للطلاب فقط")}
      </div>
    </form>
  </div>;
}

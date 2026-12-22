"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiError, apiGet, apiMutate, formatDateTime, formatMoney } from "../lib/api";
import { Classroom } from "./classroom";
import { dashboardRole, useAccount } from "./account";
import { DashboardShell } from "./dashboard-shell";

type Person = {id:string;displayName:string};
type Details = {
  token:string|null; canEnter:boolean; id:string; startsAt:string; endsAt:string; status:string; now:number; side:"student"|"tutor";
  course:{id:string;title:string}|null;
  student:Person; tutor:Person; currency:string; priceMinor:number; payments:{status:string}[];
  review:{rating:number;comment:string}|null; lessonSession:{tutorNotes:string|null}|null;
};
const button="rounded-2xl bg-ink px-5 py-3 text-center font-bold text-white disabled:opacity-50";
const card="rounded-3xl bg-white p-6 shadow-sm sm:p-8";
const labels:Record<string,string>={CANCELLED:"الحجز ملغي",EXPIRED:"انتهت مهلة الحجز",COMPLETED:"اكتمل الدرس",PENDING_PAYMENT:"بانتظار الدفع"};

function calendar(b:Details) {
  const stamp=(date:string)=>new Date(date).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const url=location.origin+"/lessons/"+b.token+"?join=1";
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Maharat//Lessons//AR","BEGIN:VEVENT",
    "UID:"+b.id+"@maharat","DTSTAMP:"+stamp(new Date().toISOString()),"DTSTART:"+stamp(b.startsAt),
    "DTEND:"+stamp(b.endsAt),"SUMMARY:درس فردي على مهارات","URL:"+url,"DESCRIPTION:"+url,
    ...["P1D","PT1H","PT10M"].flatMap(t=>["BEGIN:VALARM","TRIGGER:-"+t,"ACTION:DISPLAY","DESCRIPTION:موعد درس مهارات","END:VALARM"]),
    "END:VEVENT","END:VCALENDAR",""];
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));
  a.download="maharat-"+b.id.slice(0,8)+".ics";
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

function clock(ms:number) {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  const days=Math.floor(seconds/86400);
  const text=[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
  return <>{days>0 && <span className="text-xl">{days} يوم </span>}<bdi dir="ltr">{text}</bdi></>;
}

export function Lesson({id,confirmed,join}:{id:string;confirmed:boolean;join:boolean}) {
  const {account}=useAccount();
  const [b,setBooking]=useState<Details>();
  const [offset,setOffset]=useState(0);
  const [now,setNow]=useState(0);
  const [room,setRoom]=useState<boolean | null>(join && id.startsWith("v1_") ? null : false);
  const [copy,setCopy]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const path="/lessons/"+encodeURIComponent(id);
  const load=useCallback(async()=>{
    try {
      const data=await apiGet<Details>(path);
      setRoom(current=>data.canEnter && (current ?? true));
      setOffset(data.now-Date.now()); setNow(data.now); setBooking(old=>old?.token && data.token && old.endsAt===data.endsAt ? {...data,token:old.token} : data); setError("");
    } catch(e) {
      setRoom(false);
      setError(e instanceof ApiError && [401,403,404].includes(e.status) ? "الدرس غير متاح لهذا الحساب. سجّل الدخول بالحساب المرتبط بالحجز." : "تعذّر تحميل الدرس. تحقّق من الاتصال.");
    }
  },[path]);
  useEffect(()=>{
    void load();
    const sync=setInterval(load,15000);
    window.addEventListener("focus",load);
    return ()=>{clearInterval(sync);window.removeEventListener("focus",load);};
  },[load]);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()+offset),1000);
    return ()=>clearInterval(timer);
  },[offset]);

  async function action(type:"cancel"|"complete"|"review"|"notes",body?:unknown) {
    if(type==="cancel" && !confirm("إلغاء الدرس واسترداد المبلغ التجريبي بالكامل؟")) return;
    setBusy(true);setMessage("");
    try {
      if(type==="cancel"||type==="complete") await apiMutate("/bookings/"+b!.id+"/"+type,"PATCH");
      else await apiMutate("/lessons/"+b!.id+"/"+type,"POST",body);
      setMessage({cancel:"تم إلغاء الحجز.",complete:"تم تسجيل إتمام الدرس.",review:"شكرًا لتقييمك.",notes:"تم حفظ الملاحظات ومشاركتها مع الطالب."}[type]);
    } catch {setMessage("تعذّر تنفيذ الطلب. راجع حالة الدرس وحاول مجددًا.");}
    finally {await load();setBusy(false);}
  }

  // Lesson pages open inside the dashboard of the side the viewer is on (student or tutor).
  const role=b?.side ?? (account ? dashboardRole(account) : "student");
  if(error || !b) return <DashboardShell role={role} title="تفاصيل الدرس" subtitle="موعد الدرس وحالته والفصل الافتراضي." user={account}>
    <div className="max-w-lg space-y-5 rounded-3xl bg-white p-8 shadow-sm">
      <p>{error || "جارٍ تحميل الدرس…"}</p>
      {error && <div className="flex gap-4"><Link href={"/login?lesson="+encodeURIComponent(id)} className={button}>تسجيل الدخول</Link><button onClick={load}>إعادة المحاولة</button></div>}
    </div>
  </DashboardShell>;

  const start=Date.parse(b.startsAt), end=Date.parse(b.endsAt);
  const active=b.status==="CONFIRMED", ended=now>=end, early=now<start;
  const open=!!b.token && active && now>=start-600000 && !ended;
  const student=b.side==="student";
  const other=student?b.tutor:b.student;
  const payment=b.payments.some(p=>p.status==="REFUNDED")?"مسترد":b.payments.some(p=>p.status==="CAPTURED")?"مدفوع":"غير مدفوع";
  const heading=active?(ended?"انتهى وقت الدرس":!early?"الدرس جارٍ الآن":confirmed?"تم تأكيد حجزك":"درس مؤكد"):labels[b.status];
  const notes=b.lessonSession?.tutorNotes;
  const submit=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    if(student) void action("review",{rating:Number(fields.get("rating")),comment:fields.get("comment")});
    else void action("notes",{notes:fields.get("notes")});
  };

  if(room && open && b.token) return <Classroom title={b.course?.title ?? "درس فردي"} id={b.token} name={other.displayName} remaining={clock(early?start-now:end-now)} early={early} onLeave={()=>{setRoom(false);void load();}}/>;

  return <DashboardShell role={role} title="تفاصيل الدرس" subtitle={(b.course?.title ?? "درس فردي")+" مع "+other.displayName} user={account}>
    <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
      <section className={card}>
        <p className="font-bold text-teal">{b.course?.title ?? "درس فردي"} · <bdi>#{b.id.slice(0,8)}</bdi></p>
        <h2 className="mt-3 text-3xl font-black">{heading}</h2>
        <p className="mt-6 break-words rounded-2xl bg-sand p-5 text-xl font-bold">{student?"المعلّم":"الطالب"} · {other.displayName}</p>
        <dl className="my-5 divide-y divide-ink/10">
          {[["بتوقيت القاهرة",formatDateTime(b.startsAt)],["المدة",(end-start)/60000+" دقيقة"],["قيمة الدرس",formatMoney(b.priceMinor,b.currency)],["الدفع التجريبي",payment]].map(([label,value])=>
            <div key={label} className="flex flex-wrap justify-between gap-2 py-4"><dt>{label}</dt><dd className="font-bold">{value}</dd></div>)}
        </dl>
        {active && early && <div className="flex flex-wrap justify-between gap-3 text-sm font-bold">
          {b.token && <button onClick={()=>calendar(b)} className="text-teal">＋ إضافة للتقويم مع تذكيرات</button>}
          <button disabled={busy} onClick={()=>action("cancel")} className="text-rose-700">إلغاء الحجز</button>
        </div>}
        {student && <Link href={"/student/book/"+b.tutor.id+(b.course?"?course="+b.course.id:"")+"#booking"} className="mt-6 block font-bold text-teal">احجز درسًا آخر مع نفس المعلّم ←</Link>}
      </section>
      <aside className="space-y-5">
        {active && !ended && <div className="rounded-[2rem] bg-ink p-7 text-center text-white shadow-card">
          <p className="text-sm font-bold">{early?"باقي على بداية الدرس":"الوقت المتبقي في الدرس"}</p>
          <div role="timer" className="my-5 text-4xl font-black tabular-nums">{clock(early?start-now:end-now)}</div>
          <button disabled={!open} onClick={()=>setRoom(true)} className="w-full rounded-2xl bg-coral p-4 font-black text-ink disabled:bg-white/15 disabled:text-white">دخول الفصل</button>
          {b.token && <button className="mt-4 rounded-xl border border-white/30 px-5 py-2 font-bold" onClick={async()=>{
            const url=location.origin+"/lessons/"+b.token+"?join=1";
            try { await navigator.clipboard.writeText(url); setCopy("تم نسخ رابط الفصل"); }
            catch { setCopy(url); }
          }}>نسخ رابطك الشخصي</button>}
          <p role="status" className="break-all text-sm select-all">{copy}</p>
          <p className="mt-4 text-sm leading-7 text-white/80">{!b.token?"الدخول غير متاح. يلزم تأكيد الدفع وتفعيل رابط الحصة.":open?"الفصل مفتوح الآن. الكاميرا والميكروفون مغلقان عند الدخول.":"يفتح الفصل قبل الموعد بعشر دقائق."}</p>
        </div>}
        {active && ended && <div className={card}>{student?"في انتظار تأكيد المعلّم لإتمام الدرس قبل التقييم.":<button className={button} disabled={busy} onClick={()=>action("complete")}>تأكيد إتمام الدرس</button>}</div>}
        {b.status==="COMPLETED" && <section className={card}>
          {student && notes && <div className="mb-6"><h2 className="font-black">ملاحظات المعلّم والواجب</h2><p className="mt-2 whitespace-pre-wrap break-words">{notes}</p></div>}
          {b.review && <p className="mb-4 break-words font-bold">تقييم الدرس · {b.review.rating} / 5<br/>{b.review.comment}</p>}
          {(!student || !b.review) && <form onSubmit={submit} className="grid gap-4">
            <h2 className="text-xl font-black">{student?"كيف كان الدرس؟":"ملاحظات وواجب للطالب"}</h2>
            {student && <select name="rating" aria-label="التقييم" className="rounded-xl border p-3" required defaultValue=""><option value="">اختر تقييمك</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} من 5</option>)}</select>}
            <textarea aria-label="ملاحظات" name={student?"comment":"notes"} required={!student} defaultValue={student?"":notes??""} maxLength={student?1500:4000} rows={4} className="min-w-0 rounded-xl border p-4" placeholder={student?"تعليق اختياري":"ملاحظاتك هتظهر للطالب"}/>
            <button disabled={busy} className={button}>{student?"إرسال التقييم":"حفظ ومشاركة الملاحظات"}</button>
          </form>}
        </section>}
        <p role="status" className="font-bold">{message}</p>
      </aside>
    </div>
  </DashboardShell>;
}

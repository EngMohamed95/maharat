"use client";

import { PasswordField } from "./password-field";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { sessionChanged } from "./account";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const input = "mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal focus:outline-teal";
const days = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];

export function RegisterForm({applying,tutor}:{applying:boolean;tutor?:string}) {
  const [teacher,setTeacher] = useState(applying);
  const [pending,setPending] = useState(false);
  const [sent,setSent] = useState(false);
  const [error,setError] = useState("");


  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data = {
      ...fields, displayName:String(fields.displayName).trim(),
      kind: teacher ? "tutor" : "student",
      ...(teacher ? { rate:Number(fields.rate), day:Number(fields.day), hour:Number(fields.hour),
        headline:String(fields.headline).trim(), biography:String(fields.biography).trim() } : {}),
    };
    setPending(true);
    setError("");
    try {
      const csrf = await fetch(API+"/auth/csrf",{credentials:"include"}).then(r=>r.json());
      const response = await fetch(API+"/auth/register",{
        method:"POST",credentials:"include",headers:{"content-type":"application/json","x-csrf-token":csrf.csrfToken},
        body:JSON.stringify(data),
      });
      if(response.status===409) return setError("هذا البريد مسجّل بالفعل. سجّل الدخول بحسابك.");
      if(response.status===429) return setError("محاولات كثيرة. حاول بعد دقيقة.");
      if(response.status===400) return setError("راجع البيانات وطول النصوص بعد حذف المسافات الزائدة.");
      if(!response.ok) throw Error();
      const course=new URLSearchParams(location.search).get("course");
      sessionChanged();
      if(teacher) setSent(true);
      else window.location.replace(tutor ? "/student/book/"+encodeURIComponent(tutor)+(course?"?course="+encodeURIComponent(course):"")+"#booking" : "/student");
    } catch { setError("تعذّر إكمال التسجيل. تحقق من الاتصال وحاول مجددًا."); }
    finally { setPending(false); }
  }

  if(sent) return <section className="space-y-5 rounded-3xl bg-white p-8 shadow-card">
    <h1 className="text-2xl font-black">طلب التدريس قيد المراجعة</h1>
    <p>أنشأنا حسابك. تقدر تستخدم لوحة الطالب الآن، وهيظهر ملفك في دليل المعلّمين بعد موافقة الإدارة.</p>
    <Link href="/student" className="block font-bold text-teal">فتح لوحة الطالب ←</Link>
  </section>;

  return <form onSubmit={submit} className="rounded-[2rem] bg-white p-6 shadow-card sm:p-9">
    <h1 className="text-3xl font-black">إنشاء حساب</h1>
    <fieldset disabled={pending} className="mt-6 grid min-w-0 gap-5 font-bold">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-sand p-1">
        {["طالب","معلّم"].map((label,i)=><button key={label} type="button" onClick={()=>{setTeacher(Boolean(i));setError("");}} aria-pressed={Boolean(i)===teacher} className="rounded-xl p-3 aria-pressed:bg-ink aria-pressed:text-white">{label}</button>)}
      </div>
      <label>الاسم الكامل<input className={input} name="displayName" autoComplete="name" required minLength={2} maxLength={120}/></label>
      <label>البريد الإلكتروني<input className={input} dir="ltr" name="email" type="email" autoComplete="email" required maxLength={320}/></label>
      <PasswordField label="كلمة المرور · ٨ أحرف على الأقل" className={input} name="password" autoComplete="new-password" dir="ltr"  required minLength={8} maxLength={128} />
      {teacher && <>
        <p className="rounded-xl bg-sand p-4 text-sm leading-6">تراجع الإدارة طلبك قبل نشر ملفك. اختر فترة أسبوعية مدتها ساعتان لاستقبال الحجوزات بتوقيت القاهرة.</p>
        <label>عنوان ملفك<input className={input} name="headline" placeholder="مثال: معلّم محادثة إنجليزية للمبتدئين" required minLength={5} maxLength={180}/></label>
        <label>نبذة عن خبرتك وطريقة التدريس · ٢٠ حرفًا على الأقل<textarea rows={4} className={input} name="biography" required minLength={20} maxLength={3000}/></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>لغة التدريس<select className={input} name="language">
            <option value="ar">العربية</option><option value="en">الإنجليزية</option><option value="fr">الفرنسية</option><option value="de">الألمانية</option><option value="es">الإسبانية</option>
          </select></label>
          <label>سعر الساعة بالدولار<input className={input} name="rate" type="number" required min={1} max={1000}/></label>
          <label>يوم التدريس<select className={input} name="day">{days.map((d,i)=><option value={i} key={d}>{d}</option>)}</select></label>
          <label>الفترة الأسبوعية<select className={input} name="hour" dir="ltr" defaultValue="16">{Array.from({length:23},(_,i)=><option key={i} value={i}>{i}:00 – {i+2}:00</option>)}</select></label>
        </div>
      </>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <button className="rounded-xl bg-coral p-4 font-black text-white disabled:opacity-60">{pending?"جارٍ التسجيل…":teacher?"إرسال طلب التدريس":"إنشاء حساب طالب"}</button>
    </fieldset>
    <Link href="/login" className="mt-5 block text-center font-bold text-teal">عندك حساب؟ سجّل الدخول</Link>
  </form>;
}

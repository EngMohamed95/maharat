"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiGet, apiMutate, ApiError, formatDateTime } from "../lib/api";
import { Panel } from "./dashboard-shell";
import { GroupCourseForm, LearningGroupCard, LearningGroupCourse, TeachingGroupCard, TeachingGroupCourse } from "./group-courses";

type Lesson = {id:string; startsAt:string;status:string;student?:{id:string;displayName:string}};
type Course = {id:string;title:string;description?:string;kind:"PRIVATE"|"GROUP";tutorId?:string;tutor?:{displayName:string};bookings:Lesson[]};
const field="mt-2 block w-full rounded-xl border border-ink/15 bg-white p-3 font-normal";

function Roster({lessons}:{lessons:Lesson[]}) {
  const students=new Map<string,{name:string;lessons:Lesson[]}>();
  for(const lesson of lessons) {
    const person=lesson.student;
    if(!person) continue;
    if(!students.has(person.id)) students.set(person.id,{name:person.displayName,lessons:[]});
    students.get(person.id)!.lessons.push(lesson);
  }
  if(!students.size) return <p className="mt-3 text-sm text-ink/60">لا يوجد طلاب مشتركين حتى الآن.</p>;
  return <div className="mt-4">
    <h4 className="mb-2 text-sm font-bold text-teal">الطلاب المشتركون ({students.size})</h4>
    {[...students].map(([id,student])=><details key={id} className="border-t border-ink/10 py-3">
      <summary className="cursor-pointer text-sm font-bold">{student.name} · عدد الدروس {student.lessons.length}</summary>
      <Dates lessons={student.lessons}/>
    </details>)}
  </div>;
}

function Dates({lessons}:{lessons:Lesson[]}) {
  return <ul className="mt-3 grid max-h-60 gap-2 overflow-y-auto">
    {lessons.map(l=><li key={l.id}>
      <Link className="flex flex-wrap justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm hover:text-teal" href={"/lessons/"+l.id}>
        <span>{formatDateTime(l.startsAt)}</span>
        <span className="font-bold">{l.status==="COMPLETED"?"مكتمل":"تفاصيل الدرس"} ←</span>
      </Link>
    </li>)}
  </ul>;
}

export function Courses({teaching=false,version}:{teaching?:boolean;version?:object}) {
  const [rows,setRows]=useState<Course[]>();
  const [creating,setCreating]=useState<false|"PRIVATE"|"GROUP">(false);
  const [error,setError]=useState("");
  const [loadingError,setLoadingError]=useState(false);
  const [saving,setSaving]=useState(false);
  const load=useCallback(async()=>{
    try {
      const data=await apiGet<Course[]>(teaching?"/courses/teaching":"/courses/learning");
      setRows(data);setLoadingError(false);
    } catch {setRows(undefined);setLoadingError(true);}
  },[teaching]);
  useEffect(()=>{
    void load();
    window.addEventListener("focus",load);
    return ()=>window.removeEventListener("focus",load);
  },[load,version]);

  async function create(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setSaving(true);setError("");
    try {
      await apiMutate("/courses","POST",{title:String(data.get("title")).trim(),description:data.get("description")});
      setCreating(false);await load();
    }catch(e){
      setError(e instanceof ApiError && e.status===409?"عندك كورس بنفس الاسم. اختر اسمًا آخر.":"تعذّر إنشاء الكورس. راجع الاسم وحاول مجددًا.");
    }finally{setSaving(false);}
  }

  return <div><Panel title={teaching?"كورساتي وطلابي":"الكورسات المشترك فيها"}
    action={teaching?<button onClick={()=>{setCreating(creating?false:"GROUP");setError("");}} disabled={saving} className="min-h-11 rounded-full bg-teal px-4 py-2 text-sm font-bold text-white">{creating?"إلغاء":"＋ إضافة كورس"}</button>:<Link href="/student/groups" className="text-sm font-bold text-teal">الكورسات الجماعية ←</Link>}>
    {creating && <div className="mb-5 rounded-2xl bg-sand p-3 sm:p-5">
      <div role="radiogroup" aria-label="نوع الكورس" className="mb-5 grid gap-2 sm:grid-cols-2">
        {([["GROUP","كورس جماعي","مجموعة بعدد وسعر ومواعيد تحددها، ويبدأ لما العدد يكتمل."],["PRIVATE","دروس فردية","الطالب يحجز درس لوحده في مواعيدك المتاحة بسعر ساعتك."]] as const).map(([kind,label,hint])=>
          <button type="button" role="radio" aria-checked={creating===kind} key={kind} onClick={()=>{setCreating(kind);setError("");}}
            className={"rounded-xl border-2 p-4 text-start "+(creating===kind?"border-teal bg-white":"border-transparent bg-white/60")}>
            <b className="block">{label}</b><span className="mt-1 block text-sm text-ink/60">{hint}</span>
          </button>)}
      </div>
      {creating==="GROUP" ? <GroupCourseForm onCreated={()=>{setCreating(false);void load();}}/> :
      <form onSubmit={create} className="grid gap-4 text-sm font-bold">
      <label>اسم الكورس<input className={field} name="title" placeholder="مثال: محادثة إنجليزية للمبتدئين" required minLength={2} maxLength={120}/></label>
      <label>وصف مختصر<textarea name="description" className={field} maxLength={1000} rows={2}/></label>
      <p className="font-normal">هيظهر الكورس في ملفك العام بسعر ساعتك ومواعيدك الحالية. كل طالب بيحجز درس فردي.</p>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <button disabled={saving} className="justify-self-start rounded-xl bg-ink px-5 py-3 text-white">{saving?"جارٍ النشر…":"نشر الكورس"}</button>
    </form>}
    </div>}
    {loadingError?<button onClick={load}>تعذّر تحميل الكورسات. اضغط للمحاولة مجددًا.</button>:!rows?<p>جارٍ التحميل…</p>:!rows.length?
      <p className="text-sm leading-7 text-ink/70">{teaching?"أضف أول كورس: جماعي بعدد ومواعيد وسعر تحددها، أو دروس فردية يختارها الطالب وقت الحجز.":"اشترك في كورس جماعي من تبويب الكورسات الجماعية، أو احجز درسًا في كورس معلّم، وهيظهر هنا مع مواعيده."}</p>:
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map(course=>course.kind==="GROUP" ? (teaching
          ? <TeachingGroupCard key={course.id} course={course as unknown as TeachingGroupCourse} onChange={load}/>
          : <LearningGroupCard key={course.id} course={course as unknown as LearningGroupCourse} onChange={load}/>) :
        <article key={course.id} className="min-w-0 break-words rounded-2xl bg-[#f6f7f9] p-5">
          <p className="text-xs font-black text-ink/45">دروس فردية</p>
          <h3 className="text-lg font-black">{course.title}</h3>
          {teaching ? <>
            <p className="mt-1 whitespace-pre-wrap text-sm text-ink/70">{course.description}</p>
            <Roster lessons={course.bookings}/>
          </> : <>
            <p className="mt-1 font-bold text-teal">{course.tutor?.displayName}</p>
            <Dates lessons={course.bookings}/>
            <Link className="mt-3 inline-block text-sm font-bold text-teal" href={"/student/book/"+course.tutorId+"?course="+course.id+"#booking"}>حجز درس جديد في الكورس ←</Link>
          </>}
        </article>)}
      </div>}
  </Panel></div>;
}

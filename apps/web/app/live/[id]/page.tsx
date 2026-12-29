"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { GroupMeeting } from "../../../components/group-meeting";
import { Classroom } from "../../../components/classroom";
import { COURSE_STARTED } from "../../../components/course-ring";
import { apiGet, ApiError } from "../../../lib/api";

type Info={limit:number;title:string;name:string;side:"student"|"tutor";endsAt:string};

export default function LiveCourse(){
  const {id}=useParams<{id:string}>();
  const [room,setRoom]=useState<Info>();
  const [message,setMessage]=useState("جارٍ فتح فصل الفيديو…");
  const [demo,setDemo]=useState<Info["side"]>();
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    let active=true;
    const mode=new URLSearchParams(location.search).get("preview");
    setDemo(mode==="student"||mode==="tutor"?mode:undefined);
    const enter=()=>void apiGet<Info>("/lessons/course/"+id+"/live").then(info=>{if(active)setRoom(old=>old??info)}).catch(err=>{
      if(!active)return;
      if(err instanceof ApiError && err.status===401)location.replace("/login?live="+encodeURIComponent(id));
      else setMessage("الفصل غير متاح دلوقتي. لو المدرّس لسه ما بدأش الكورس، افتح نفس اللينك في ميعاد الحصة. ولو بدأ، تأكد إنك داخل بالحساب المسجّل في الكورس.");
    });
    enter();
    // A student waiting on this page goes in as soon as the tutor starts.
    window.addEventListener(COURSE_STARTED,enter);
    const timer=setInterval(()=>setSeconds(n=>n+1),1000);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener(COURSE_STARTED,enter)};
  },[id]);
  if(!room)return <main dir="rtl" className="grid min-h-screen place-content-center gap-5 bg-ink p-6 text-white">
    <p>{message}</p><a className="underline" href={"/login?live="+encodeURIComponent(id)}>تسجيل الدخول بحساب آخر</a>
  </main>;
  const left=Math.max(0,Math.ceil((Date.parse(room.endsAt)-Date.now())/60000));
  if(!left)return <p>انتهى الكورس</p>;
  if(!demo) return <GroupMeeting id={id} room={room} minutes={left} />;
  return <Classroom title={room.title+(demo?" • محاكاة محلية":"")} id={"course_"+id} name={demo?(demo==="student"?"المدرّس":"الطالب"):room.name}
    demo={demo} previewUrl={"/live/"+id+"?preview="+(demo==="student"?"tutor":"student")}
    early={false} remaining={demo?Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):Math.floor(left/60)+" س "+left%60+" د حتى نهاية الكورس"}
    onLeave={()=>location.assign("/"+room.side+"/courses")}/>;
}

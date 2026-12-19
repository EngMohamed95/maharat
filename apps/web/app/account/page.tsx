"use client";

import { FormEvent, useState } from "react";
import { API_URL, apiGet, apiMutate, ApiError } from "../../lib/api";
import { Avatar, dashboardRole, sessionChanged, useAccount, type Account } from "../../components/account";
import { DashboardShell } from "../../components/dashboard-shell";
import { PasswordField } from "../../components/password-field";

const field="mt-2 block w-full rounded-xl border border-ink/15 p-3 font-normal focus:outline-teal";
const button="rounded-xl bg-ink px-5 py-3 font-bold text-white disabled:opacity-50";

export default function AccountPage(){
  const {account}=useAccount();
  return account ? <Settings user={account}/> : null;
}

function Settings({user}:{user:Account}){
  const {refresh}=useAccount();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState({area:"",text:"",ok:false});
  const teacher=user.roles.includes("TUTOR");
  const show=(area:string)=>notice.area===area && <p role="status" className={notice.ok?"text-teal":"text-rose-700"}>{notice.text}</p>;

  async function save(area:string,work:()=>Promise<unknown>){
    setBusy(true);setNotice({area,text:"جارٍ الحفظ…",ok:true});
    try{
      await work();
      if(area==="password"){
        sessionChanged();location.replace("/login?passwordChanged=1");return;
      }
      await refresh();setNotice({area,text:"تم حفظ التغييرات.",ok:true});
    }catch(e){
      const status=e instanceof ApiError?e.status:0;
      const text=status===429?"محاولات كثيرة، حاول بعد دقيقة.":status===401?"انتهت الجلسة. سجّل الدخول مجددًا.":
        area==="photo"?"اختر صورة JPG أو PNG أو WebP بحد أقصى ٥ ميجابايت و٢٥ ميجابكسل.":
        area==="password" && status===403?"تحقّق من كلمة المرور الحالية.":"تعذّر الحفظ. راجع البيانات والاتصال.";
      setNotice({area,text,ok:false});
    }finally{setBusy(false);}
  }

  async function upload(file:File){
    if(file.size>5*1024*1024) throw Error();
    const form=new FormData();form.set("photo",file);
    const {csrfToken}=await apiGet<{csrfToken:string}>("/auth/csrf");
    const response=await fetch(API_URL+"/account/avatar",{method:"POST",credentials:"include",headers:{"x-csrf-token":csrfToken},body:form});
    if(!response.ok) throw new ApiError(response.status,"");
  }

  function password(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const currentPassword=f.get("current"),newPassword=f.get("password");
    if(newPassword!==f.get("repeat") || currentPassword===newPassword || !String(newPassword).trim()){
      setNotice({area:"password",ok:false,text:"اختر كلمة مرور مختلفة عن الحالية وتأكد من تطابقها مع التأكيد."});return;
    }
    void save("password",()=>apiMutate("/account/password","PATCH",{currentPassword,newPassword}));
  }

  return <DashboardShell role={dashboardRole(user)} title="الملف الشخصي والأمان" subtitle="عدّل صورتك وبياناتك، وغيّر كلمة المرور لحماية حسابك." user={user}>
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <section className="grid min-w-0 gap-5 rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex items-center gap-4">
          <Avatar user={user} size="h-20 w-20 text-2xl"/>
          <div className="min-w-0"><h2 className="truncate text-xl font-black">{user.displayName}</h2><p dir="ltr" className="truncate text-right text-sm">{user.email}</p></div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="cursor-pointer rounded-xl bg-sand px-4 py-3 font-bold text-teal focus-within:ring-2">
            {user.avatar?"تغيير الصورة":"رفع صورة"}
            <input type="file" disabled={busy} className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e=>{
              const file=e.target.files?.[0];e.target.value="";if(file) void save("photo",()=>upload(file));
            }}/>
          </label>
          {user.avatar && <button disabled={busy} onClick={()=>save("photo",()=>apiMutate("/account/avatar","DELETE"))} className="text-sm font-bold text-rose-700">إزالة الصورة</button>}
        </div>
        <p className="text-sm leading-6 text-ink/70">JPG أو PNG أو WebP حتى ٥ ميجابايت. {teacher?"يظهر اسمك وصورتك ونبذتك في دليل المعلّمين.":"صورتك ونبذتك خاصتان بحسابك. يظهر اسمك لمعلّميك."}</p>
        {show("photo")}
        <form onSubmit={e=>{
          e.preventDefault();const data=new FormData(e.currentTarget);
          void save("profile",()=>apiMutate("/account","PATCH",{displayName:String(data.get("displayName")).trim(),bio:data.get("bio")}));
        }}>
          <fieldset disabled={busy} className="grid gap-4 font-bold">
            <label>الاسم<input className={field} name="displayName" defaultValue={user.displayName} minLength={2} maxLength={120} required/></label>
            <label>{teacher?"نبذة عن التدريس":"نبذة عني وأهداف التعلّم"}<textarea className={field} rows={4} name="bio" maxLength={3000} required={teacher} defaultValue={user.bio}/></label>
            {show("profile")}
            <button className={button}>حفظ الملف الشخصي</button>
          </fieldset>
        </form>
      </section>
      <form method="post" onSubmit={password} className="min-w-0 rounded-3xl bg-white p-6 shadow-sm">
        <fieldset disabled={busy} className="grid gap-5 font-bold">
          <legend className="mb-4 text-xl font-black">تغيير كلمة المرور</legend>
          <PasswordField className={field} label="كلمة المرور الحالية" name="current" autoComplete="current-password" required minLength={8} maxLength={128}/>
          <PasswordField className={field} label="كلمة المرور الجديدة · ٨ أحرف على الأقل" name="password" autoComplete="new-password" required minLength={8} maxLength={128}/>
          <PasswordField className={field} label="تأكيد كلمة المرور الجديدة" name="repeat" autoComplete="new-password" required minLength={8} maxLength={128}/>
          <p className="text-sm font-normal leading-6">بعد التغيير سيتم تسجيل خروجك من كل الأجهزة، بما فيها هذا الجهاز.</p>
          {show("password")}
          <button className={button}>تغيير كلمة المرور</button>
        </fieldset>
      </form>
    </div>
  </DashboardShell>;
}

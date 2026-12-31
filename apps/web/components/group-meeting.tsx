"use client";
import {useEffect,useRef,useState} from "react";
import {Mic,MicOff,Video,VideoOff,MonitorUp,MessageCircle,PhoneOff,Users,Maximize,X,RefreshCw} from "lucide-react";
import {BrandLogo} from "./brand-logo";
import {useText} from "./ui";
import {useAccount} from "./account";
import {messageTime,useChat} from "./course-chat";
import {MeetingClient,type Tile} from "./meeting-client";

function Participant({tile,self=false}:{tile:Tile;self?:boolean}){
  const t=useText();
  const audio=useRef<HTMLAudioElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [blocked,setBlocked]=useState(false);
  useEffect(()=>{
    const a=audio.current;
    if(!a||!tile.audio)return;
    a.srcObject=tile.audio;
    const play=()=>void a.play().catch(()=>{if(a.paused && a.srcObject)setBlocked(true)});
    const track=tile.audio.getAudioTracks()[0];
    track.addEventListener("unmute",play);
    if(!track.muted)play();
    return ()=>{track.removeEventListener("unmute",play);a.srcObject=null;};
  },[tile.audio]);
  useEffect(()=>{
    const v=video.current;
    if(!v)return;
    v.srcObject=tile.video??null;
    if(tile.video && tile.mode) void v.play().catch(()=>{});
    return ()=>{v.srcObject=null;};
  },[tile.video,tile.mode]);
  return <article className={"relative grid min-h-48 place-items-center overflow-hidden rounded-2xl border "+
    (tile.mode==="screen"?"col-span-full min-h-[45vh] border-teal bg-black":tile.tutor?"border-teal bg-[#10333c]":"border-white/10 bg-[#192848]")}>
    {!self && <audio autoPlay ref={audio} onPlaying={()=>setBlocked(false)}/>}
    {!tile.mode && <div className="grid justify-items-center gap-2 pb-5">
      <b className="grid h-16 w-16 place-items-center rounded-full bg-teal text-2xl">{tile.name[0]}</b>
      <span className="max-w-56 truncate font-bold">{tile.name}</span>
      <span className="text-xs text-slate-300">{tile.state==="connecting"?t("جارٍ الاتصال…","Connecting…"):tile.state==="failed"?t("تعذّر الاتصال","Connection failed"):tile.tutor?t("المعلم","Tutor"):t("طالب","Student")}</span>
    </div>}
    <video autoPlay muted playsInline ref={video} className={tile.mode?"absolute inset-0 h-full w-full object-contain":"hidden"}/>
    <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 text-xs">
      <span className="flex min-w-0 items-center gap-2 rounded-lg bg-black/60 px-2 py-1.5">
        {tile.mic?<Mic size={15}/>:<MicOff size={15} className="text-rose-300"/>}
        <b className="truncate">{self?t("أنت","You"):tile.name}</b>
        {tile.mode==="screen" && t("مشاركة الشاشة","Screen")}
      </span>
      {tile.mode && <button aria-label={t("تكبير","Full screen")} onClick={()=>void video.current?.requestFullscreen?.()} className="rounded-lg bg-black/60 p-2"><Maximize size={18}/></button>}
    </div>
    {blocked && <button className="absolute top-2 rounded-lg bg-teal p-2" onClick={()=>void audio.current?.play().catch(()=>{})}>{t("تشغيل الصوت","Play audio")}</button>}
  </article>;
}

type Info={title:string;side:"student"|"tutor";name:string;limit:number;endsAt:string};
export function GroupMeeting({id,room,minutes}:{id:string;room:Info;minutes:number}){
  const t=useText();
  const client=useRef<MeetingClient|null>(null);
  const [tiles,setTiles]=useState<Tile[]>([]);
  const [self,setSelf]=useState<Tile>({key:"me",tutor:room.side==="tutor",name:room.name,mic:false,mode:null,state:"online"});
  const [state,setState]=useState("joining");
  const [attempt,retry]=useState(0);
  const [pending,setPending]=useState("");
  const [error,setError]=useState("");
  const [chat,setChat]=useState(false);
  const {account}=useAccount();
  const {rows:messages,state:chatState,more,send,older}=useChat("/courses/"+id+"/chat");
  const [draft,setDraft]=useState("");
  const [sending,setSending]=useState(false);
  const [chatError,setChatError]=useState(false);
  const opened=useRef(Date.now());
  const last=messages.at(-1);
  const unread=chat?0:messages.filter(m=>m.at>opened.current&&m.author!==account?.id).length;
  async function chatAction(work:()=>Promise<void>){
    if(sending)return;
    setSending(true);setChatError(false);
    try{await work();}catch{setChatError(true);}finally{setSending(false);}
  }
  function showChat(open:boolean){opened.current=Math.max(Date.now(),last?.at??0);setChat(open);}
  const [inputs,setInputs]=useState<MediaDeviceInfo[]>([]);
  const [device,setDevice]=useState("");
  const log=useRef<HTMLDivElement>(null);
  const online=tiles.filter(x=>x.state==="online").length;
  const large=tiles.length>=5;
  const crowded=tiles.length>=12;
  const cameraSize=crowded?240:large?360:640;
  useEffect(()=>{
    const c=new MeetingClient(id,setTiles,setState);
    client.current=c;
    setTiles([]);setState("joining");setError("");setPending("");
    setSelf(x=>({...x,mic:false,mode:null,video:undefined}));
    const timer=setTimeout(()=>void c.start(),0);
    const stop=()=>{clearTimeout(timer);c.stop();};
    window.addEventListener("pagehide",stop);
    return ()=>{client.current=null;stop();window.removeEventListener("pagehide",stop);};
  },[id,attempt]);
  useEffect(()=>{
    const devices=navigator.mediaDevices;
    if(!devices?.enumerateDevices)return;
    let active=true;
    const refresh=async()=>{
      const list=await devices.enumerateDevices().catch(()=>[]);
      if(active)setInputs(list.filter(d=>d.kind==="audioinput"&&d.deviceId&&d.deviceId!=="default"));
    };
    void refresh();devices.addEventListener("devicechange",refresh);
    return ()=>{active=false;devices.removeEventListener("devicechange",refresh)};
  },[self.mic]);
  useEffect(()=>{
    const track=client.current?.camera;
    if(track && self.mode==="camera") void track.applyConstraints({width:{ideal:cameraSize},height:{ideal:cameraSize*9/16},frameRate:{ideal:large?10:20}}).catch(()=>{});
  },[large,cameraSize,self.mode]);
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[last?.id,chat]);

  async function toggle(kind:"audio"|"camera"|"screen"){
    const c=client.current;
    if(!c || pending || state!=="online")return;
    setPending(kind);setError("");
    const mic=kind==="audio";
    let track:MediaStreamTrack|undefined;
    const sync=()=>setSelf(x=>({...x,mic:!!c.mic,mode:c.mode,video:c.camera?new MediaStream([c.camera]):undefined}));
    try{
      if(mic?!c.mic:c.mode!==kind){
        const stream=kind==="screen"?await navigator.mediaDevices.getDisplayMedia({video:{frameRate:8},audio:false}):
          await navigator.mediaDevices.getUserMedia(mic?
            {audio:{echoCancellation:true,noiseSuppression:true,deviceId:device?{exact:device}:undefined}}:
            {video:{width:{ideal:cameraSize},frameRate:{ideal:large?10:20}}});
        track=stream.getTracks()[0];
        if(client.current!==c){track.stop();return;}
        track.onended=()=>{
          if(client.current!==c || (mic?c.mic:c.camera)!==track)return;
          void c.share(kind).catch(()=>{});sync();
        };
      }
      await c.share(kind,track);
    }catch(e){
      if(client.current!==c)return;
      const code=e instanceof Error?e.name:"";
      if(code==="NotAllowedError"&&mic)setError(t("اسمح بالميكروفون من إعدادات الموقع بجوار العنوان ثم حدّث الصفحة.","Allow microphone access in site settings, then reload."));
      else if(code==="NotReadableError"||code==="NotFoundError"||code==="OverconstrainedError"){
        if(mic)setDevice("");
        setError(t("الجهاز مش متاح. اقفل التطبيقات اللي بتستخدمه أو اختار جهاز تاني.","Device unavailable. Close other apps or select a different device."));
      }else setError(t("تعذّر تشغيل الوسائط. راجع الإذن والاتصال وحاول مجددًا.","Check permissions and connection, then retry."));
    }finally{if(client.current===c){sync();setPending("");}}
  }
  const controls=[
    {kind:"audio",Icon:self.mic?Mic:MicOff,label:self.mic?t("كتم الميكروفون","Mute"):t("تشغيل الميكروفون","Unmute"),active:self.mic},
    {kind:"camera",Icon:self.mode==="camera"?Video:VideoOff,label:self.mode==="camera"?t("إيقاف الكاميرا","Stop video"):t("الكاميرا","Camera"),active:self.mode==="camera"},
    {kind:"screen",Icon:MonitorUp,label:self.mode==="screen"?t("إيقاف المشاركة","Stop sharing"):t("مشاركة الشاشة","Share screen"),active:self.mode==="screen"}
  ] as const;
  const action="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-bold aria-pressed:bg-teal disabled:opacity-40";
  const failed=tiles.some(x=>x.state==="failed");
  return <main className="live-lesson flex min-h-dvh flex-col bg-[#0b1626] text-white">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
      <div className="flex items-center gap-4"><BrandLogo theme="dark"/><div><h1 className="font-bold">{room.title}</h1>
        <span className="text-xs text-slate-300">{minutes} {t("دقيقة متبقية","minutes left")}</span></div></div>
      <div className="flex items-center gap-3 text-sm"><Users size={19}/><b dir="ltr">{tiles.length+1} / {room.limit}</b>
        <span role="status">{state==="full"?t("اكتمل العدد","Meeting full"):state==="error"?t("انقطع الاتصال","Disconnected"):state!=="online"?t("جارٍ الدخول…","Joining…"):!tiles.length?t("في انتظار الآخرين","Waiting for others"):online===tiles.length?t("متصل","Connected"):t("متصل مع ","Connected to ")+online}</span>
        {(failed||state==="error"||state==="full")&&<button className={action} onClick={()=>retry(x=>x+1)}><RefreshCw size={16}/>{t("إعادة الاتصال","Reconnect")}</button>}
      </div>
    </header>
    <div className="flex flex-1 gap-4 p-4">
      <section className="flex min-w-0 flex-1 flex-col gap-3">
        <div className={"grid grid-cols-1 flex-1 gap-3 "+(tiles.length>6?"grid-cols-2 md:grid-cols-3 xl:grid-cols-4":tiles.length>1?"md:grid-cols-2 xl:grid-cols-3":tiles.length?"md:grid-cols-2":"")}>
          {[self,...tiles].sort((a,b)=>Number(b.mode==="screen")-Number(a.mode==="screen")).map(tile=>
            <Participant key={tile.key} tile={tile} self={tile.key==="me"}/>)}
        </div>
        {error && <p role="alert" className="text-center text-sm text-rose-200">{error}</p>}
        {pending && <p className="text-center text-sm">{t("راجع طلب الإذن في المتصفح","Check the browser permission prompt")}</p>}
        {inputs.length>0 && <label className="flex flex-wrap items-center justify-center gap-2 text-xs">
          {t("مصدر الصوت","Microphone input")}
          <select className="max-w-full rounded-lg bg-slate-800 p-2" disabled={self.mic||!!pending} value={device} onChange={e=>setDevice(e.target.value)}>
            <option value="">{t("الميكروفون الافتراضي","Default microphone")}</option>
            {inputs.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||t("ميكروفون ","Mic ")+(i+1)}</option>)}
          </select>{self.mic&&t("اكتم الميكروفون لتغييره","Mute to switch")}
        </label>}
      </section>
      {chat&&<aside className="flex w-80 max-w-full flex-col gap-3 rounded-2xl border border-white/10 bg-[#142337] p-4">
        <h2 className="flex items-center justify-between font-bold">{t("محادثة الفصل","Meeting chat")}<button onClick={()=>showChat(false)} aria-label={t("إغلاق","Close")}><X/></button></h2>
        <p className="text-xs text-slate-300">{t("الرسائل محفوظة، وهتلاقيها في شات الكورس بعد الحصة.","Messages are saved in the course chat after the lesson.")}</p>
        <div ref={log} role="log" className="h-48 max-h-[60vh] flex-1 space-y-3 overflow-auto">
          {more&&<button disabled={sending} className="mx-auto block text-xs underline" onClick={()=>void chatAction(older)}>{t("عرض رسائل أقدم","Show older messages")}</button>}
          {messages.map(m=><p key={m.id} className={"whitespace-pre-wrap break-words rounded-xl p-3 text-sm "+(m.author===account?.id?"bg-teal":"bg-white/10")}>
            <b className="block text-xs">{m.author===account?.id?t("أنت","You"):m.name}{m.tutor&&t(" · المدرس"," · Tutor")} <small className="font-normal opacity-75">{messageTime(m.at)}</small></b>{m.text}</p>)}
        </div>
        <form className="flex gap-2" onSubmit={e=>{
          e.preventDefault();
          const text=draft.trim();
          if(text)void chatAction(async()=>{await send(text);setDraft("");});
        }}>
          <input value={draft} readOnly={sending} onChange={e=>setDraft(e.target.value)} className="min-w-0 flex-1 rounded-xl bg-white/10 p-3" maxLength={1500} required placeholder={t("اكتب رسالة…","Message…")}/>
          <button className={action} disabled={sending||chatState!=="online"||!draft.trim()}>{t("إرسال","Send")}</button>
        </form>
        {chatError&&<p role="alert" className="text-sm text-rose-200">{t("تعذّر إرسال أو تحميل الرسائل. حاول تاني.","Could not send or load messages. Try again.")}</p>}
      </aside>}
    </div>
    <footer className="sticky bottom-0 flex flex-wrap justify-center gap-2 border-t border-white/10 bg-[#0b1626] p-4">
      {controls.map(({kind,active,Icon,label})=><button key={kind} data-device={kind} className={action} aria-pressed={active} disabled={state!=="online"||!!pending} onClick={()=>void toggle(kind)}><Icon size={19}/>{label}</button>)}
      <button className={action} aria-pressed={chat} onClick={()=>showChat(!chat)}><MessageCircle size={18}/>{t("المحادثة","Chat")}{unread>0&&<span className="grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1">{unread}</span>}</button>
      <button className="flex items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-bold" onClick={()=>{client.current?.stop();location.assign("/"+room.side+"/courses")}}><PhoneOff size={18}/>{t("مغادرة","Leave")}</button>
    </footer>
  </main>;
}

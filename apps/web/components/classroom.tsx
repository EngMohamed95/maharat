"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate } from "../lib/api";

import { demoSignals } from "./demo-signals";

type Props={previewUrl?:string;demo?:"student"|"tutor";title:string;id:string;name:string;remaining:ReactNode;early:boolean;onLeave:()=>void};
type Kind="audio"|"video"|"screen";
type Connection={pc:RTCPeerConnection;video?:RTCRtpSender;audio?:RTCRtpSender;chat:RTCDataChannel|null};
type Signal={peer:string|null;sdp?:string};

async function publish(pc:RTCPeerConnection,path:string,to:string,description:RTCSessionDescriptionInit,bus?:ReturnType<typeof demoSignals>) {
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=="complete") await new Promise<void>(resolve=>{
    const timer=setTimeout(resolve,5000);
    pc.onicegatheringstatechange=()=>{
      if(pc.iceGatheringState==="complete"){clearTimeout(timer);resolve();}
    };
  });
  if(pc.signalingState==="closed") return;
  if(bus) return bus.send(to,pc.localDescription!.sdp);
  await apiMutate(path+"/signal","POST",{to,sdp:pc.localDescription?.sdp});
}

export function Classroom({previewUrl,demo,title,id,name,remaining,early,onLeave}:Props) {
  const [showChat,setShowChat]=useState(true);
  useEffect(()=>{
    const narrow=window.matchMedia("(max-width: 1023px)");
    const resize=()=>setShowChat(!narrow.matches);
    const close=(event:KeyboardEvent)=>{if(narrow.matches && event.key==="Escape") setShowChat(false);};
    resize();
    narrow.addEventListener("change",resize);
    window.addEventListener("keydown",close);
    return ()=>{narrow.removeEventListener("change",resize);window.removeEventListener("keydown",close);};
  },[]);
  const [remoteVideo,setRemoteVideo]=useState(false);
  const local=useRef<HTMLVideoElement>(null);
  const remote=useRef<HTMLVideoElement>(null);
  const connection=useRef<Connection|null>(null);
  const [ready,setReady]=useState(false);
  const [status,setStatus]=useState("جارٍ فتح الفصل…");
  const [attempt,setAttempt]=useState(0);
  const [media,setMedia]=useState<{video?:Kind;audio?:Kind}>({});
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [messages,setMessages]=useState<{mine:boolean;text:string}[]>([]);
  const chatEnd=useRef<HTMLDivElement>(null);

  useEffect(()=>{chatEnd.current?.scrollTo(0,chatEnd.current.scrollHeight);},[messages,showChat]);

  useEffect(()=>{
    let stopped=false, joined=false, peer="", timer:ReturnType<typeof setTimeout>;
    const key=crypto.randomUUID();
    const path="/lessons/"+id+"/room/"+key;
    let bus:ReturnType<typeof demoSignals>|undefined;
    function disconnect() {
      const c=connection.current;
      connection.current=null;
      if(c){
        c.video?.track?.stop(); c.audio?.track?.stop();
        c.chat?.close(); c.pc.close();
      }
      if(local.current) local.current.srcObject=null;
      if(remote.current) remote.current.srcObject=null;
      setMedia({});setReady(false);setRemoteVideo(false);
    }
    function create(initiator:boolean) {
      const pc=new RTCPeerConnection();
      const c:Connection={pc,chat:null};
      if(initiator) {
        c.audio=pc.addTransceiver("audio",{direction:"sendrecv"}).sender;
        c.video=pc.addTransceiver("video",{direction:"sendrecv"}).sender;
      }
      connection.current=c;
      const stream=new MediaStream();
      if(remote.current) remote.current.srcObject=stream;
      pc.ontrack=e=>{
        stream.addTrack(e.track);
        e.track.onunmute=()=>{void remote.current?.play().catch(()=>setError("اضغط تشغيل الصوت لاستئنافه."));};
      };
      const attach=(channel:RTCDataChannel)=>{
        c.chat=channel;
        channel.binaryType="arraybuffer";
        channel.onopen=()=>{if(connection.current===c){setReady(true);setStatus("متصل");}};
        channel.onmessage=e=>{
          if(connection.current!==c) return;
          if(e.data instanceof ArrayBuffer && e.data.byteLength===1) setRemoteVideo(new Uint8Array(e.data)[0]===1);
          if(typeof e.data==="string" && e.data.length<=1500) setMessages(m=>[...m.slice(-99),{mine:false,text:e.data}]);
        };
        channel.onclose=()=>{if(connection.current===c){setReady(false);setStatus("انقطع الاتصال. أعد الاتصال بالفصل.");}};
      };
      if(initiator) attach(pc.createDataChannel("chat"));
      else pc.ondatachannel=e=>attach(e.channel);
      pc.onconnectionstatechange=()=>{
        if(connection.current===c && pc.connectionState==="failed"){
          disconnect();setStatus("تعذّر الاتصال المباشر. راجع الشبكة وأعد الاتصال.");
        }
      };
      return pc;
    }
    async function run(){
      try {
        if(demo) bus=demoSignals(id,demo,key);
        const {side}=demo?{side:demo}:await apiMutate<{side:string}>(path,"POST");
        joined=!demo;
        if(stopped) {void apiMutate(path,"DELETE").catch(()=>{});return;}
        const initiator=side==="tutor";
        async function poll(){
          try {
            const data=bus?bus.poll():await apiGet<Signal>(path);
            if(stopped) return;
            if(!data.peer) {
              if(peer){disconnect();peer="";}
              setStatus("في انتظار "+name);
            } else {
              if(data.peer!==peer) {
                disconnect();peer=data.peer;
                setStatus("جارٍ توصيل الطرفين…");
                const pc=create(initiator);
                if(initiator) await publish(pc,path,peer,await pc.createOffer(),bus);
              }
              const pc=connection.current?.pc;
              if(!stopped && pc && data.sdp && !pc.remoteDescription) {
                await pc.setRemoteDescription({type:initiator?"answer":"offer",sdp:data.sdp});
                if(!initiator && connection.current?.pc===pc) {
                  for(const transceiver of pc.getTransceivers()) {
                    transceiver.direction="sendrecv";
                    if(transceiver.receiver.track.kind==="audio") connection.current.audio=transceiver.sender;
                    else connection.current.video=transceiver.sender;
                  }
                  await publish(pc,path,peer,await pc.createAnswer(),bus);
                }
              }
            }
            if(!stopped) timer=setTimeout(poll,demo?500:3000);
          } catch {
            if(!stopped){disconnect();setStatus("توقّف الاتصال. تحقّق من الموعد وأعد الاتصال.");}
          }
        }
        await poll();
      } catch {if(!stopped) setStatus("تعذّر فتح الفصل. راجع حالة الحجز وموعده.");}
    }
    timer=setTimeout(run,0);
    const stop=()=>{
      if(stopped) return;
      stopped=true;bus?.close();clearTimeout(timer);disconnect();
      if(joined) void apiMutate(path,"DELETE").catch(()=>{});
    };
    window.addEventListener("pagehide",stop);
    return ()=>{window.removeEventListener("pagehide",stop);stop();};
  },[attempt,id,name,demo]);

  async function toggle(kind:Kind) {
    const c=connection.current;
    if(!c || pending) return;
    const type=kind==="audio"?"audio":"video";
    const sender=c[type];
    if(!sender) return;
    const old=sender.track;
    setPending(true);setError("");
    let track:MediaStreamTrack|undefined;
    try {
      if(media[type]!==kind) {
        const stream=kind==="screen"?await navigator.mediaDevices.getDisplayMedia({video:true,audio:false}):
          await navigator.mediaDevices.getUserMedia({video:kind==="video",audio:kind==="audio"});
        track=stream.getTracks()[0];
        if(connection.current!==c){track.stop();return;}
        track.onended=()=>{
          if(connection.current!==c || sender.track!==track) return;
          void sender.replaceTrack(null);
          if(type==="video" && c.chat?.readyState==="open") c.chat.send(new Uint8Array([0]));
          if(type==="video" && local.current) local.current.srcObject=null;
          setMedia(m=>({...m,[type]:undefined}));
        };
      }
      await sender.replaceTrack(track??null);
      old?.stop();
      if(connection.current!==c){track?.stop();return;}
      if(type==="video" && c.chat?.readyState==="open") c.chat.send(new Uint8Array([track?1:0]));
      if(type==="video" && local.current) local.current.srcObject=track?new MediaStream([track]):null;
      setMedia(m=>({...m,[type]:track?kind:undefined}));
    } catch {track?.stop();setError("تعذّر تشغيل الجهاز أو المشاركة. راجع الإذن وتوفّر الجهاز.");}
    finally {setPending(false);}
  }

  function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const text=String(new FormData(e.currentTarget).get("text")).trim();
    const chat=connection.current?.chat;
    if(!text || chat?.readyState!=="open") return;
    chat.send(text);
    setMessages(m=>[...m.slice(-99),{mine:true,text}]);
    e.currentTarget.reset();
  }

  const self=demo==="tutor"?"المدرس":demo==="student"?"الطالب":"أنت";
  const opposite=demo==="tutor"?"student":"tutor";
  const icons={
    audio:"M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6",
    video:"M3 5h12v14H3z M15 10l6-4v12l-6-4",
    screen:"M3 4h18v14H3z M8 21h8 M12 15V7m-3 3 3-3 3 3",
    chat:"M3 4h18v13H9l-6 4z M7 9h10 M7 13h6",
    exit:"M9 4H4v16h5 M8 12h13m-5-5 5 5-5 5"
  };
  const icon=(key:keyof typeof icons,off=false)=><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[key]}/>{off && <path d="M2 2L22 22" stroke="#ff988d" strokeWidth="2.5"/>}</svg>;
  return <main className="live-lesson flex min-h-dvh flex-col bg-[#0b1626] text-white">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 md:px-8">
      <div className="flex items-center gap-4">
        <strong className="hidden text-xl font-black tracking-tight sm:block" dir="ltr">MAHARAT<span className="text-coral">.</span></strong>
        <div className="sm:border-r sm:border-white/20 sm:pr-4"><h1 className="font-bold">{title}</h1>
          <p role="status" className="mt-1 flex items-center gap-2 text-xs text-slate-300"><span className={"h-2 w-2 rounded-full "+(ready?"bg-emerald-400":"bg-amber-400")}/>{status}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {!demo && !ready && previewUrl && <a className="rounded-xl bg-teal px-4 py-2 font-bold" href={previewUrl}>تجربة الطرفين على جهازي</a>}
        {demo && !ready && <a className="rounded-xl bg-teal px-4 py-2 font-bold" href={previewUrl ?? ("/test-classroom?room="+id+"&side="+opposite)} target="_blank" rel="noopener noreferrer">افتح شاشة {name}</a>}
        <span className="text-slate-300">{demo?"مدة التجربة":early?"يبدأ بعد":"متبقّي"} <span className="mr-2 font-bold tabular-nums text-white">{remaining}</span></span>
      </div>
    </header>
    <div className="flex flex-1 flex-col gap-4 p-4 lg:flex-row lg:p-6">
      <section className="flex min-w-0 flex-1 flex-col justify-center gap-4">
        <div className="video-stage grid min-h-[50vh] flex-1 gap-3 md:grid-cols-2">
          <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-3xl border border-teal bg-gradient-to-br from-[#20475a] to-[#122536]">
            <div className="grid justify-items-center gap-4"><strong className="grid h-24 w-24 place-items-center rounded-full bg-[#218589] text-4xl shadow-xl">{self.at(0)}</strong><b>{self}{demo?" (أنت)":""}</b></div>
            <video ref={local} aria-label="معاينة المشاركة" autoPlay muted playsInline className={media.video?"absolute inset-0 h-full w-full bg-black object-contain":"hidden"}/>
            <span className="absolute bottom-4 right-4 flex items-center gap-2 rounded-xl bg-black/40 px-3 py-2 text-sm">{icon("audio",!media.audio)}{self}</span>
          </div>
          <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-bl from-[#343859] to-[#192338]">
            <div className="grid justify-items-center gap-4"><strong className="grid h-24 w-24 place-items-center rounded-full bg-[#6768aa] text-4xl shadow-xl">{name.at(0)}</strong><b>{name}</b><span className="text-xs text-slate-300">{ready?"متصل":"في انتظار الانضمام"}</span></div>
            <video ref={remote} aria-label="الطرف الآخر" autoPlay playsInline controls className={"absolute inset-0 h-full w-full object-contain "+(remoteVideo?"bg-black":"pointer-events-none opacity-0")}/>
            {!remoteVideo && <span className="absolute bottom-4 right-4 rounded-xl bg-black/40 px-3 py-2 text-sm">{name}</span>}
          </div>
        </div>
        <p className="text-center text-sm text-slate-300">{error || (ready?"مشاركة الشاشة تستبدل الكاميرا.":"تتفعّل أدوات الصوت والصورة عند اتصال الطرفين.")} {error && <button className="underline" onClick={()=>remote.current?.play().then(()=>setError("")).catch(()=>{})}>تشغيل الصوت</button>}</p>
      </section>
      {showChat && <aside className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-[#142337] p-5 lg:w-80">
        <h2 className="flex items-center gap-2 font-black">{icon("chat")} محادثة الحصة<button aria-label="إغلاق المحادثة" className="ms-auto h-11 w-11 rounded-full bg-white/10 text-xl lg:hidden" onClick={()=>setShowChat(false)}>×</button></h2>
        <p className="mt-2 text-xs text-slate-300">الرسائل مؤقتة وتختفي عند مغادرة الفصل.</p>
        <div ref={chatEnd} role="log" className="my-4 h-52 flex-1 space-y-3 overflow-auto lg:max-h-[58vh]">
          {!messages.length && <p className="py-16 text-center text-sm text-slate-400">{ready?"ابدأ المحادثة برسالة":"تبدأ المحادثة بعد الاتصال"}</p>}
          {messages.map((m,i)=><p key={i} className={"w-fit max-w-[95%] break-words rounded-2xl px-4 py-3 "+(m.mine?"bg-teal":"ms-auto bg-white/10")}><b className="text-xs">{m.mine?"أنت":name}</b><br/>{m.text}</p>)}
        </div>
        <form className="flex gap-2" onSubmit={send}>
          <input name="text" required maxLength={1500} aria-label="رسالة" placeholder="اكتب رسالة…" className="min-w-0 flex-1 rounded-xl bg-white/10 p-3" disabled={!ready}/>
          <button className="rounded-xl bg-teal px-4 font-bold disabled:opacity-50" disabled={!ready}>إرسال</button>
        </form>
      </aside>}
    </div>
    {!ready && <button onClick={()=>setAttempt(n=>n+1)} className="mx-auto mb-3 rounded-xl border px-4 py-2">إعادة الاتصال</button>}
    <footer className="flex flex-wrap items-center justify-center gap-3 border-t border-white/10 p-4">
      {(["audio","video","screen"] as const).map(k=>{
        const enabled=media.audio===k || media.video===k;
        return <button key={k} aria-pressed={enabled} disabled={!ready || pending} onClick={()=>toggle(k)} className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold aria-pressed:bg-teal disabled:opacity-50">
          {icon(k,!enabled && k!=="screen")}<span><span className="max-sm:sr-only">{enabled?"إيقاف ":""}{k==="screen"?"مشاركة ":""}</span>{k==="audio"?"الميكروفون":k==="screen"?"الشاشة":"الكاميرا"}</span>
        </button>;
      })}
      <button onClick={()=>setShowChat(!showChat)} aria-pressed={showChat} className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold aria-pressed:bg-teal">{icon("chat")}المحادثة</button>

      <button onClick={onLeave} className="flex items-center gap-2 rounded-2xl bg-[#ce4149] px-5 py-3 font-bold">{icon("exit")}مغادرة</button>
    </footer>
  </main>;
}

"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate } from "../lib/api";

type Props={id:string;name:string;remaining:ReactNode;early:boolean;onLeave:()=>void};
type Kind="audio"|"video"|"screen";
type Connection={pc:RTCPeerConnection;video?:RTCRtpSender;audio?:RTCRtpSender;chat:RTCDataChannel|null};
type Signal={peer:string|null;sdp?:string};

async function publish(pc:RTCPeerConnection,path:string,to:string,description:RTCSessionDescriptionInit) {
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=="complete") await new Promise<void>(resolve=>{
    const timer=setTimeout(resolve,5000);
    pc.onicegatheringstatechange=()=>{
      if(pc.iceGatheringState==="complete"){clearTimeout(timer);resolve();}
    };
  });
  if(pc.signalingState!=="closed") await apiMutate(path+"/signal","POST",{to,sdp:pc.localDescription?.sdp});
}

export function Classroom({id,name,remaining,early,onLeave}:Props) {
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

  useEffect(()=>{chatEnd.current?.scrollTo(0,chatEnd.current.scrollHeight);},[messages]);

  useEffect(()=>{
    let stopped=false, joined=false, peer="", timer:ReturnType<typeof setTimeout>;
    const path="/lessons/"+id+"/room/"+crypto.randomUUID();
    function disconnect() {
      const c=connection.current;
      connection.current=null;
      if(c){
        c.video?.track?.stop(); c.audio?.track?.stop();
        c.chat?.close(); c.pc.close();
      }
      if(local.current) local.current.srcObject=null;
      if(remote.current) remote.current.srcObject=null;
      setMedia({});setReady(false);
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
        e.track.onunmute=()=>{void remote.current?.play().catch(()=>setError("اضغط تشغيل الفيديو لاستئناف الصوت."));};
      };
      const attach=(channel:RTCDataChannel)=>{
        c.chat=channel;
        channel.onopen=()=>{if(connection.current===c){setReady(true);setStatus("متصل");}};
        channel.onmessage=e=>{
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
        const {side}=await apiMutate<{side:string}>(path,"POST");
        joined=true;
        if(stopped) {void apiMutate(path,"DELETE").catch(()=>{});return;}
        const initiator=side==="tutor";
        async function poll(){
          try {
            const data=await apiGet<Signal>(path);
            if(stopped) return;
            if(!data.peer) {
              if(peer){disconnect();peer="";}
              setStatus("في انتظار "+name);
            } else {
              if(data.peer!==peer) {
                disconnect();peer=data.peer;
                setStatus("جارٍ توصيل الطرفين…");
                const pc=create(initiator);
                if(initiator) await publish(pc,path,peer,await pc.createOffer());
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
                  await publish(pc,path,peer,await pc.createAnswer());
                }
              }
            }
            if(!stopped) timer=setTimeout(poll,3000);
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
      stopped=true;clearTimeout(timer);disconnect();
      if(joined) void apiMutate(path,"DELETE").catch(()=>{});
    };
    window.addEventListener("pagehide",stop);
    return ()=>{window.removeEventListener("pagehide",stop);stop();};
  },[attempt,id,name]);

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
          if(type==="video" && local.current) local.current.srcObject=null;
          setMedia(m=>({...m,[type]:undefined}));
        };
      }
      await sender.replaceTrack(track??null);
      old?.stop();
      if(connection.current!==c){track?.stop();return;}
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

  return <main className="min-h-screen bg-ink px-4 py-6 text-white">
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-xl font-black">الفصل · {name}</h1><p role="status" className="mt-2 text-sm">{status}</p></div>
        <div>{early?"يبدأ بعد":"متبقّي"} <span className="font-black tabular-nums">{remaining}</span></div>
        <button onClick={onLeave} className="rounded-full bg-coral px-5 py-3 font-bold text-ink">مغادرة الفصل</button>
      </header>
      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="min-w-0">
          <div className="relative overflow-hidden rounded-3xl bg-black/40">
            <video ref={remote} aria-label="الطرف الآخر" autoPlay playsInline controls className="aspect-video w-full object-contain"/>
            <video ref={local} aria-label="معاينة المشاركة" autoPlay muted playsInline className={media.video?"absolute left-3 top-3 w-1/4 rounded-xl border border-white/30":"hidden"}/>
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {(["audio","video","screen"] as const).map(k=>{
              const enabled=media.audio===k || media.video===k;
              return <button key={k} aria-pressed={enabled} disabled={!ready || pending} onClick={()=>toggle(k)} className="rounded-xl bg-white/10 p-3 font-bold aria-pressed:bg-teal disabled:opacity-50">
                {enabled?"إيقاف ":"تشغيل "}{k==="audio"?"الميكروفون":k==="screen"?"مشاركة الشاشة":"الكاميرا"}
              </button>;
            })}
            {!ready && <button onClick={()=>setAttempt(n=>n+1)} className="rounded-xl border px-4">إعادة الاتصال</button>}
          </div>
          <p className="mt-4 text-center text-sm">{error || (ready?"مشاركة الشاشة تستبدل الكاميرا.":"تتفعّل أدوات الصوت والصورة عند اتصال الطرفين.")}</p>
        </section>
        <aside className="flex min-w-0 flex-col rounded-3xl bg-white p-5 text-ink">
          <h2 className="font-black">محادثة الدرس</h2>
          <p className="mt-1 text-xs">الرسائل مؤقتة وتختفي عند مغادرة الفصل.</p>
          <div ref={chatEnd} role="log" className="my-4 h-64 flex-1 space-y-3 overflow-auto lg:max-h-96">
            {messages.map((m,i)=><p key={i} className={"break-words rounded-xl p-3 "+(m.mine?"bg-sand":"bg-teal/10")}><b>{m.mine?"أنت":name}</b><br/>{m.text}</p>)}
          </div>
          <form className="flex gap-2" onSubmit={send}>
            <input name="text" required maxLength={1500} aria-label="رسالة" placeholder="اكتب رسالة…" className="min-w-0 flex-1 rounded-xl border p-3" disabled={!ready}/>
            <button className="rounded-xl bg-teal px-4 font-bold text-white disabled:opacity-50" disabled={!ready}>إرسال</button>
          </form>
        </aside>
      </div>
    </div>
  </main>;
}

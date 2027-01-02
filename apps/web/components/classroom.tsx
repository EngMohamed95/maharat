"use client";
import { BrandLogo } from "./brand-logo";
import { useText } from "./ui";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { apiGet, apiMutate, ApiError } from "../lib/api";

import { Board } from "./board";
import { demoSignals } from "./demo-signals";
import { RecordingBar } from "./recording-bar";

type Props = {
  /** Turns on the saved whiteboard and recording. Left out in the demo room. */
  lesson?: { id: string; tutor: boolean; studentId: string };
  previewUrl?: string;
  demo?: "student" | "tutor";
  title: string;
  id: string;
  name: string;
  remaining: ReactNode;
  early: boolean;
  onLeave: () => void;
};
type Kind = "audio" | "video" | "screen";
type Connection = {
  pc: RTCPeerConnection;
  video?: RTCRtpSender;
  audio?: RTCRtpSender;
  chat: RTCDataChannel | null;
};
type Shared = Partial<Record<"audio" | "video", { kind: Kind; track: MediaStreamTrack }>>;
type Signal = { peer: string | null; sdp?: string };

async function publish(
  pc: RTCPeerConnection,
  path: string,
  to: string,
  description: RTCSessionDescriptionInit,
  bus?: ReturnType<typeof demoSignals>,
) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 5000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(timer);
          resolve();
        }
      };
    });
  if (pc.signalingState === "closed") return;
  if (bus) return bus.send(to, pc.localDescription!.sdp);
  await apiMutate(path + "/signal", "POST", { to, sdp: pc.localDescription?.sdp });
}

export function Classroom({ lesson, previewUrl, demo, title, id, name, remaining, early, onLeave }: Props) {
  const tx = useText();
  const [showChat, setShowChat] = useState(true);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1023px)");
    const resize = () => setShowChat(!narrow.matches);
    const close = (event: KeyboardEvent) => {
      if (narrow.matches && event.key === "Escape") setShowChat(false);
    };
    resize();
    narrow.addEventListener("change", resize);
    window.addEventListener("keydown", close);
    return () => {
      narrow.removeEventListener("change", resize);
      window.removeEventListener("keydown", close);
    };
  }, []);
  const [remoteVideo, setRemoteVideo] = useState(false);
  const [boardChannel, setBoardChannel] = useState<RTCDataChannel | null>(null);
  const [showBoard, setShowBoard] = useState(false);
  const boardCanvas = useRef<HTMLCanvasElement>(null);
  const local = useRef<HTMLVideoElement>(null);
  const remote = useRef<HTMLVideoElement>(null);
  const [media, setMedia] = useState<{ video?: Kind; audio?: Kind }>({});
  const speaker = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState("");
  const [micPending, setMicPending] = useState(false);
  useEffect(() => {
    const devices = navigator.mediaDevices;
    if (!devices?.enumerateDevices) return;
    let active = true;
    async function refresh() {
      const list = await devices.enumerateDevices().catch(() => []);
      if (!active) return;
      const mics = list.filter(d => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default");
      setInputs(mics);
      setMicId(id => mics.some(d => d.deviceId === id) ? id : "");
    }
    void refresh();
    devices.addEventListener("devicechange", refresh);
    return () => { active = false; devices.removeEventListener("devicechange", refresh); };
  }, [media.audio]);
  const connection = useRef<Connection | null>(null);
  // What this side is sharing. It outlives a dropped connection so a reconnect can resume it.
  const shared = useRef<Shared>({});
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState(tx("جارٍ فتح الفصل…", "Opening classroom…"));
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<{ mine: boolean; text: string }[]>([]);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEnd.current?.scrollTo(0, chatEnd.current.scrollHeight);
  }, [messages, showChat]);

  useEffect(() => {
    let stopped = false,
      stalled = false,
      rejoin = false,
      joined = false,
      peer = "",
      failures = 0,
      ice: RTCIceServer[] = [],
      timer: ReturnType<typeof setTimeout>,
      watchdog: ReturnType<typeof setTimeout>;
    let key = crypto.randomUUID();
    let path = "/lessons/" + id + "/room/" + key;
    let bus: ReturnType<typeof demoSignals> | undefined;
    function release() {
      for (const item of Object.values(shared.current)) item.track.stop();
      shared.current = {};
      if (local.current) local.current.srcObject = null;
      setMedia({});
    }
    function disconnect() {
      clearTimeout(watchdog);
      const c = connection.current;
      connection.current = null;
      if (c) {
        c.chat?.close();
        c.pc.close();
      }
      if (remote.current) remote.current.srcObject = null;
      if (speaker.current) speaker.current.srcObject = null;
      setBlocked(false);
      setReady(false);
      setRemoteVideo(false);
      setBoardChannel(null);
    }
    async function resume(c: Connection) {
      for (const type of ["audio", "video"] as const) {
        const item = shared.current[type];
        if (item?.track.readyState !== "live") continue;
        await c[type]?.replaceTrack(item.track).catch(() => {});
        if (type === "video" && connection.current === c && c.chat?.readyState === "open")
          c.chat.send(new Uint8Array([1]));
      }
    }
    // The tutor always makes the offer, so the tutor retries first. The student only steps in if nothing changed.
    function recover(c: Connection, initiator: boolean) {
      clearTimeout(watchdog);
      if (stopped || connection.current !== c) return;
      setReady(false);
      if (++failures > 5) {
        disconnect();
        release();
        clearTimeout(timer);
        stalled = true;
        setStatus(
          tx(
            "تعذّر الاتصال بين الطرفين. جرّب شبكة تانية ثم أعد الاتصال.",
            "Could not connect both sides. Try another network, then reconnect.",
          ),
        );
        return;
      }
      setStatus(tx("انقطع الاتصال. جارٍ إعادة التوصيل…", "Connection lost. Reconnecting…"));
      watchdog = setTimeout(
        () => {
          if (stopped || connection.current !== c) return;
          disconnect();
          peer = "";
          rejoin = true;
        },
        initiator ? 1000 : 12000,
      );
    }
    function create(initiator: boolean) {
      const pc = new RTCPeerConnection({ iceServers: ice });
      const c: Connection = { pc, chat: null };
      if (initiator) {
        c.audio = pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
        c.video = pc.addTransceiver("video", { direction: "sendrecv" }).sender;
      }
      connection.current = c;
      pc.ontrack = ({ track }) => {
        if (connection.current !== c) return;
        const audio = track.kind === "audio";
        const element = audio ? speaker.current : remote.current;
        if (!element) return;
        element.srcObject = new MediaStream([track]);
        track.onunmute = () => {
          if (connection.current !== c) return;
          void element.play().catch(() => {
            if (audio && connection.current === c && element.paused) setBlocked(true);
          });
        };
      };
      const attach = (channel: RTCDataChannel) => {
        c.chat = channel;
        channel.binaryType = "arraybuffer";
        channel.onopen = () => {
          if (connection.current === c) {
            clearTimeout(watchdog);
            failures = 0;
            setReady(true);
            setStatus(tx("متصل", "Connected"));
            void resume(c);
          }
        };
        channel.onmessage = (e) => {
          if (connection.current !== c) return;
          if (e.data instanceof ArrayBuffer && e.data.byteLength === 1)
            setRemoteVideo(new Uint8Array(e.data)[0] === 1);
          if (typeof e.data === "string" && e.data.length <= 1500)
            setMessages((m) => [...m.slice(-99), { mine: false, text: e.data }]);
        };
        channel.onclose = () => {
          if (connection.current === c) {
            setReady(false);
            setStatus(tx("انقطع الاتصال. جارٍ إعادة التوصيل…", "Connection lost. Reconnecting…"));
          }
        };
      };
      if (initiator) {
        attach(pc.createDataChannel("chat"));
        setBoardChannel(pc.createDataChannel("board"));
      } else
        pc.ondatachannel = ({ channel }) => {
          if (connection.current !== c) return;
          if (channel.label === "board") setBoardChannel(channel);
          else attach(channel);
        };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") recover(c, initiator);
      };
      // Covers an answer that never arrives, which would otherwise wait forever.
      watchdog = setTimeout(() => {
        if (c.chat?.readyState !== "open") recover(c, initiator);
      }, 45000);
      return pc;
    }
    async function run() {
      try {
        if (demo) bus = demoSignals(id, demo, key);
        const enter = async () => {
          const room = await apiMutate<{ side: string; iceServers: RTCIceServer[] }>(path, "POST");
          ice = room.iceServers;
          joined = true;
          return room.side;
        };
        const side = demo ?? (await enter());
        if (stopped) {
          void apiMutate(path, "DELETE").catch(() => {});
          return;
        }
        const initiator = side === "tutor";
        async function poll() {
          let negotiating = false;
          try {
            if (rejoin) {
              // A new key tells the other side to start over with us.
              if (!demo) {
                key = crypto.randomUUID();
                path = "/lessons/" + id + "/room/" + key;
                await enter();
              }
              rejoin = false;
              if (stopped) return void (joined && apiMutate(path, "DELETE").catch(() => {}));
            }
            const data = bus ? bus.poll() : await apiGet<Signal>(path);
            if (stopped) return;
            negotiating = true;
            const live =
              connection.current?.pc.connectionState === "connected" &&
              connection.current.chat?.readyState === "open";
            if (!data.peer) {
              // The other side may only have lost touch with the server. Keep a call that still works.
              if (live) {
                timer = setTimeout(poll, 3000);
                return;
              }
              if (peer) {
                disconnect();
                peer = "";
                // If the same person returns, both sides must negotiate from scratch.
                rejoin = true;
              }
              setStatus(tx("في انتظار ", "Waiting for ") + name);
            } else {
              if (data.peer !== peer) {
                disconnect();
                peer = data.peer;
                setStatus(tx("جارٍ توصيل الطرفين…", "Connecting participants…"));
                const pc = create(initiator);
                if (initiator) await publish(pc, path, peer, await pc.createOffer(), bus);
              }
              const pc = connection.current?.pc;
              if (!stopped && pc && data.sdp && !pc.remoteDescription) {
                await pc.setRemoteDescription({ type: initiator ? "answer" : "offer", sdp: data.sdp });
                if (!initiator && connection.current?.pc === pc) {
                  for (const transceiver of pc.getTransceivers()) {
                    transceiver.direction = "sendrecv";
                    if (transceiver.receiver.track.kind === "audio") connection.current.audio = transceiver.sender;
                    else connection.current.video = transceiver.sender;
                  }
                  await publish(pc, path, peer, await pc.createAnswer(), bus);
                }
              }
            }
            if (!stopped && !stalled) timer = setTimeout(poll, demo ? 500 : 3000);
          } catch (e) {
            if (stopped || stalled) return;
            const code = e instanceof ApiError ? e.status : 0;
            // Gone: the server restarted and forgot the room. Enter again and leave a working call alone.
            if (code === 410) await enter().catch(() => {});
            if (stopped) return;
            // Only a definite refusal ends the lesson. Anything else is a network problem worth retrying.
            // While negotiating, a refusal usually means the other side has just rejoined with a new key.
            const refused = !negotiating && [400, 401, 403, 404, 409].includes(code);
            if (!refused) {
              if (negotiating) {
                disconnect();
                peer = "";
                rejoin = true;
              }
              timer = setTimeout(poll, 3000);
            } else {
              disconnect();
              release();
              setStatus(
                tx(
                  "توقّف الاتصال. تحقّق من الموعد وأعد الاتصال.",
                  "Connection stopped. Check the time and reconnect.",
                ),
              );
            }
          }
        }
        await poll();
      } catch {
        if (!stopped)
          setStatus(
            tx("تعذّر فتح الفصل. راجع حالة الحجز وموعده.", "Cannot open classroom. Check booking status and time."),
          );
      }
    }
    timer = setTimeout(run, 0);
    const stop = () => {
      if (stopped) return;
      stopped = true;
      bus?.close();
      clearTimeout(timer);
      disconnect();
      release();
      if (joined) void apiMutate(path, "DELETE").catch(() => {});
    };
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [attempt, id, name, demo]);

  async function toggle(kind: Kind) {
    const c = connection.current;
    const type = kind === "audio" ? "audio" : "video";
    if (!ready && media[type] === kind) {
      // Switching off must work while reconnecting, otherwise the device would come back on by itself.
      shared.current[type]?.track.stop();
      delete shared.current[type];
      if (type === "video" && local.current) local.current.srcObject = null;
      setMedia((m) => ({ ...m, [type]: undefined }));
      return;
    }
    if (!c || pending) return;
    const sender = c[type];
    if (!sender) {
      setError(tx("أعد الاتصال بالفصل ثم حاول مرة أخرى.", "Reconnect to the classroom and try again."));
      return;
    }
    if (kind === "audio" && !media.audio) {
      setMicPending(true);
      void speaker.current?.play().catch(() => {});
    }
    const old = shared.current[type]?.track;
    setPending(true);
    setError("");
    let track: MediaStreamTrack | undefined;
    try {
      if (media[type] !== kind) {
        const stream =
          kind === "screen"
            ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
            : await navigator.mediaDevices.getUserMedia({ video: kind === "video", audio: kind === "audio" && (micId ? { deviceId: { exact: micId } } : true) });
        track = stream.getTracks()[0];
        if (connection.current !== c) {
          track.stop();
          return;
        }
        track.onended = () => {
          if (shared.current[type]?.track !== track) return;
          delete shared.current[type];
          // The connection may have been replaced since this track started.
          const now = connection.current;
          void now?.[type]?.replaceTrack(null).catch(() => {});
          if (type === "video" && now?.chat?.readyState === "open") now.chat.send(new Uint8Array([0]));
          if (type === "video" && local.current) local.current.srcObject = null;
          setMedia((m) => ({ ...m, [type]: undefined }));
        };
      }
      await sender.replaceTrack(track ?? null);
      old?.stop();
      delete shared.current[type];
      if (connection.current !== c) {
        track?.stop();
        if (type === "video" && local.current) local.current.srcObject = null;
        setMedia((m) => ({ ...m, [type]: undefined }));
        return;
      }
      if (track) shared.current[type] = { kind, track };
      if (type === "video" && c.chat?.readyState === "open") c.chat.send(new Uint8Array([track ? 1 : 0]));
      if (type === "video" && local.current) local.current.srcObject = track ? new MediaStream([track]) : null;
      setMedia((m) => ({ ...m, [type]: track ? kind : undefined }));
    } catch (cause) {
      track?.stop();
      if (connection.current !== c) return;
      const code = cause instanceof Error ? cause.name : "";
      if (kind !== "audio") {
        setError(tx("تعذّر تشغيل الجهاز أو المشاركة. راجع الإذن وتوفّر الجهاز.", "Check device availability and permissions."));
      } else if (code === "NotAllowedError" || code === "SecurityError") {
        setError(tx("المتصفح منع الميكروفون. من إعدادات الموقع بجوار العنوان اختر السماح للميكروفون، ثم حدّث الصفحة.", "Allow microphone access in site settings next to the address bar, then reload."));
      } else if (code === "NotReadableError" || code === "AbortError") {
        setError(tx("تعذّر فتح الميكروفون. اقفل أي برنامج بيستخدمه أو اختار ميكروفون تاني.", "Close other apps using the microphone or select another input."));
      } else if (code === "NotFoundError" || code === "OverconstrainedError") {
        setMicId("");
        setError(tx("الميكروفون غير متاح. وصّل ميكروفون أو جرّب الجهاز الافتراضي.", "Connect a microphone or retry with the default input."));
      } else {
        setError(tx("تعذّر تشغيل الميكروفون. افتح الفصل في Chrome أو Edge وأعد المحاولة.", "Open the classroom in Chrome or Edge and retry the microphone.") + (code ? " (" + code + ")" : ""));
      }
    } finally {
      setMicPending(false);
      setPending(false);
    }
  }

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get("text")).trim();
    const chat = connection.current?.chat;
    if (!text || chat?.readyState !== "open") return;
    chat.send(text);
    setMessages((m) => [...m.slice(-99), { mine: true, text }]);
    e.currentTarget.reset();
  }

  const self =
    demo === "tutor" ? tx("المدرس", "Tutor") : demo === "student" ? tx("الطالب", "Student") : tx("أنت", "You");
  const opposite = demo === "tutor" ? "student" : "tutor";
  const icons = {
    audio: "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6",
    video: "M3 5h12v14H3z M15 10l6-4v12l-6-4",
    screen: "M3 4h18v14H3z M8 21h8 M12 15V7m-3 3 3-3 3 3",
    chat: "M3 4h18v13H9l-6 4z M7 9h10 M7 13h6",
    board: "M3 4h18v12H3z M12 16v4 M8 20h8 M7 12l3-4 3 3 4-4",
    exit: "M9 4H4v16h5 M8 12h13m-5-5 5 5-5 5",
  };
  const icon = (key: keyof typeof icons, off = false) => (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[key]} />
      {off && <path d="M2 2L22 22" stroke="#ff988d" strokeWidth="2.5" />}
    </svg>
  );
  return (
    <main className="live-lesson flex min-h-dvh flex-col bg-[#0b1626] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 md:px-8">
        <div className="flex items-center gap-4">
          <span className="hidden sm:block">
            <BrandLogo theme="dark" />
          </span>
          <div className="sm:border-r sm:border-white/20 sm:pr-4">
            <h1 className="font-bold">{title}</h1>
            <p role="status" className="mt-1 flex items-center gap-2 text-xs text-slate-300">
              <span className={"h-2 w-2 rounded-full " + (ready ? "bg-emerald-400" : "bg-amber-400")} />
              {status}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {!demo && !ready && previewUrl && <a className="btn" href={previewUrl}>{tx("تجربة","Preview both sides")}</a>}
          {demo && !ready && (
            <a
              className="rounded-xl bg-teal px-4 py-2 font-bold"
              href={previewUrl ?? ("/test-classroom?room=" + id + "&side=" + opposite)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {tx("افتح شاشة ", "Open screen ")}
              {name}
            </a>
          )}
          <span className="text-slate-300">
            {demo
              ? tx("مدة التجربة", "Trial length")
              : early
                ? tx("يبدأ بعد", "Starts in")
                : tx("متبقّي", "Remaining")}{" "}
            <span className="mr-2 font-bold tabular-nums text-white">{remaining}</span>
          </span>
        </div>
      </header>
      {lesson && (
        <RecordingBar
          lessonId={lesson.id}
          tutor={lesson.tutor}
          ready={ready}
          sources={{
            videos: () => [local.current, remote.current],
            board: () => (showBoard ? boardCanvas.current : null),
            audio: () => [shared.current.audio?.track, (speaker.current?.srcObject as MediaStream | null)?.getAudioTracks()[0]],
            names: [tx("أنت", "You"), name],
          }}
        />
      )}
      <div className="flex flex-1 flex-col gap-4 p-4 lg:flex-row lg:p-6">
        <section className="flex min-w-0 flex-1 flex-col justify-center gap-4">
          <Board
            lessonId={lesson?.id}
            studentId={lesson?.studentId}
            tutor={lesson?.tutor ?? demo === "tutor"}
            channel={boardChannel}
            visible={showBoard}
            onActivity={() => setShowBoard(true)}
            canvasRef={boardCanvas}
          />
          <div className={"video-stage grid gap-3 md:grid-cols-2 " + (showBoard ? "with-board" : "min-h-[50vh] flex-1")}>
            <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-3xl border border-teal bg-teal/30">
              <div className="grid justify-items-center gap-4">
                <strong className="grid h-24 w-24 place-items-center rounded-full bg-teal text-4xl shadow-xl">
                  {self.at(0)}
                </strong>
                <b>
                  {self}
                  {demo ? tx(" (أنت)", " (you)") : ""}
                </b>
              </div>
              <video
                ref={local}
                aria-label={tx("معاينة المشاركة", "Sharing preview")}
                autoPlay
                muted
                playsInline
                className={media.video ? "absolute inset-0 h-full w-full bg-black object-contain" : "hidden"}
              />
              <span className="absolute bottom-4 right-4 flex items-center gap-2 rounded-xl bg-black/40 px-3 py-2 text-sm">
                {icon("audio", !media.audio)}
                {self}
              </span>
            </div>
            <div className="relative grid min-h-52 place-items-center overflow-hidden rounded-3xl border border-white/10 bg-coral/30">
              <div className="grid justify-items-center gap-4">
                <strong className="grid h-24 w-24 place-items-center rounded-full bg-coral text-4xl shadow-xl">
                  {name.at(0)}
                </strong>
                <b>{name}</b>
                <span className="text-xs text-slate-300">
                  {ready ? tx("متصل", "Connected") : tx("في انتظار الانضمام", "Waiting to join")}
                </span>
              </div>
              <audio ref={speaker} autoPlay onPlaying={() => setBlocked(false)} />
              <video
                muted
                ref={remote}
                aria-label={tx("الطرف الآخر", "Other participant")}
                autoPlay
                playsInline
                controls
                className={
                  "absolute inset-0 h-full w-full object-contain " +
                  (remoteVideo ? "bg-black" : "pointer-events-none opacity-0")
                }
              />
              {!remoteVideo && (
                <span className="absolute bottom-4 right-4 rounded-xl bg-black/40 px-3 py-2 text-sm">{name}</span>
              )}
            </div>
          </div>
          <p className="text-center text-sm text-slate-300">
            {micPending ? tx("وافق على طلب المتصفح لتشغيل الميكروفون.", "Allow microphone access in the browser prompt.") : error ||
              (ready
                ? tx("مشاركة الشاشة تستبدل الكاميرا.", "Sharing replaces your camera.")
                : tx(
                    "تتفعّل أدوات الصوت والصورة عند اتصال الطرفين.",
                    "Audio and video activate when both participants connect.",
                  ))}{" "}
            {blocked && (
              <button
                className="underline"
                onClick={() =>
                  speaker.current
                    ?.play()
                    .then(() => setBlocked(false))
                    .catch(() => {})
                }
              >
                {tx("تشغيل الصوت", "Play audio")}
              </button>
            )}
          </p>
          {ready && inputs.length > 0 && (
            <label className="flex flex-wrap items-center justify-center gap-2 text-sm">
              {tx("مصدر الصوت", "Microphone input")}
              <select className="max-w-full rounded-lg bg-slate-800 p-2 text-white"
                disabled={pending || !!media.audio} value={micId} onChange={event => setMicId(event.target.value)}>
                <option value="">{tx("الميكروفون الافتراضي", "Default microphone")}</option>
                {inputs.map((device, index) => <option key={device.deviceId} value={device.deviceId}>
                  {device.label || tx("ميكروفون ", "Microphone ") + (index + 1)}
                </option>)}
              </select>
              {media.audio && tx("اكتم الميكروفون لتغييره", "Mute to switch inputs")}
            </label>
          )}
        </section>
        {showChat && (
          <aside className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-[#142337] p-5 lg:w-80">
            <h2 className="flex items-center gap-2 font-black">
              {icon("chat")}
              {tx(" محادثة الحصة", " Lesson chat")}
              <button
                aria-label={tx("إغلاق المحادثة", "Close chat")}
                className="ms-auto h-11 w-11 rounded-full bg-white/10 text-xl lg:hidden"
                onClick={() => setShowChat(false)}
              >
                ×
              </button>
            </h2>
            <p className="mt-2 text-xs text-slate-300">
              {tx("الرسائل مؤقتة وتختفي عند مغادرة الفصل.", "Messages disappear when you leave.")}
            </p>
            <div ref={chatEnd} role="log" className="my-4 h-52 flex-1 space-y-3 overflow-auto lg:max-h-[58vh]">
              {!messages.length && (
                <p className="py-16 text-center text-sm text-slate-400">
                  {ready
                    ? tx("ابدأ المحادثة برسالة", "Start the conversation")
                    : tx("تبدأ المحادثة بعد الاتصال", "Chat starts once connected")}
                </p>
              )}
              {messages.map((m, i) => (
                <p
                  key={i}
                  className={
                    "w-fit max-w-[95%] break-words rounded-2xl px-4 py-3 " +
                    (m.mine ? "bg-teal" : "ms-auto bg-white/10")
                  }
                >
                  <b className="text-xs">{m.mine ? tx("أنت", "You") : name}</b>
                  <br />
                  {m.text}
                </p>
              ))}
            </div>
            <form className="flex gap-2" onSubmit={send}>
              <input
                name="text"
                required
                maxLength={1500}
                aria-label={tx("رسالة", "Message")}
                placeholder={tx("اكتب رسالة…", "Type a message…")}
                className="min-w-0 flex-1 rounded-xl bg-white/10 p-3"
                disabled={!ready}
              />
              <button className="rounded-xl bg-teal px-4 font-bold disabled:opacity-50" disabled={!ready}>
                {tx("إرسال", "Send")}
              </button>
            </form>
          </aside>
        )}
      </div>
      {!ready && (
        <button onClick={() => setAttempt((n) => n + 1)} className="mx-auto mb-3 rounded-xl border px-4 py-2">
          {tx("إعادة الاتصال", "Reconnect")}
        </button>
      )}
      <footer className="flex flex-wrap items-center justify-center gap-3 border-t border-white/10 p-4">
        {(["audio", "video", "screen"] as const).map((k) => {
          const enabled = media.audio === k || media.video === k;
          return (
            <button
              key={k}
              aria-label={k === "audio" ? enabled ? tx("كتم الميكروفون", "Mute microphone") : tx("تشغيل الميكروفون", "Turn on microphone") : undefined}
              aria-pressed={enabled}
              disabled={pending || (!ready && !enabled)}
              onClick={() => toggle(k)}
              className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold aria-pressed:bg-teal disabled:opacity-50"
            >
              {icon(k, !enabled && k !== "screen")}
              <span>
                <span className="max-sm:sr-only">
                  {enabled ? tx("إيقاف ", "Suspend ") : k === "audio" ? tx("تشغيل ", "Turn on ") : ""}
                  {k === "screen" ? tx("مشاركة ", "Share ") : ""}
                </span>
                {k === "audio"
                  ? tx("الميكروفون", "Mic")
                  : k === "screen"
                    ? tx("الشاشة", "Screen")
                    : tx("الكاميرا", "Camera")}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setShowChat(!showChat)}
          aria-pressed={showChat}
          className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold aria-pressed:bg-teal"
        >
          {icon("chat")}
          {tx("المحادثة", "Chat")}
        </button>

        <button
          onClick={() => setShowBoard(!showBoard)}
          aria-pressed={showBoard}
          className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold aria-pressed:bg-teal"
        >
          {icon("board")}
          {tx("السبورة", "Board")}
        </button>
        <button onClick={onLeave} className="flex items-center gap-2 rounded-2xl bg-red-700 px-5 py-3 font-bold">
          {icon("exit")}
          {tx("مغادرة", "Leave")}
        </button>
      </footer>
    </main>
  );
}

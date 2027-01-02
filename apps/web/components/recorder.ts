"use client";
import { ApiError, apiMutate } from "../lib/api";
import { apiUpload } from "../lib/platform";

const VIDEO = "video/webm;codecs=vp8,opus";
const AUDIO = "audio/webm;codecs=opus";
export const canRecord = () => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(VIDEO) && MediaRecorder.isTypeSupported(AUDIO);

export type Sources = {
  videos: () => (HTMLVideoElement | null)[];
  board: () => HTMLCanvasElement | null;
  audio: () => (MediaStreamTrack | undefined)[];
  names: string[];
};

/**
 * Records the lesson in the tutor's browser: both videos (and the whiteboard) drawn on one canvas, both voices mixed.
 * The call is peer to peer, so there is no server in the middle that could record it.
 */
export function startRecording(lessonId: string, part: number, sources: Sources, onProblem: (error: unknown) => void) {
  const base = `/lesson-tools/${lessonId}/recording`;
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext("2d")!;
  const fit = (source: HTMLVideoElement | HTMLCanvasElement, x: number, y: number, w: number, h: number) => {
    const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
    const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
    if (!sw || !sh) return;
    const scale = Math.min(w / sw, h / sh);
    context.drawImage(source, x + (w - sw * scale) / 2, y + (h - sh * scale) / 2, sw * scale, sh * scale);
  };
  const live = (video: HTMLVideoElement | null) => video && video.videoWidth > 0 && (video.srcObject as MediaStream | null)?.getVideoTracks().some((t) => t.readyState === "live" && !t.muted);
  const draw = () => {
    context.fillStyle = "#0b1626";
    context.fillRect(0, 0, 1280, 720);
    const board = sources.board();
    // With the whiteboard open, the faces move to a narrow column beside it.
    const areas = board ? [[1000, 0, 280, 360], [1000, 360, 280, 360]] : [[0, 0, 640, 720], [640, 0, 640, 720]];
    if (board) fit(board, 0, 0, 1000, 720);
    sources.videos().forEach((video, i) => {
      const [x, y, w, h] = areas[i];
      if (live(video)) return fit(video!, x, y, w, h);
      context.fillStyle = "#ffffff";
      context.font = "600 28px sans-serif";
      context.textAlign = "center";
      context.fillText(sources.names[i], x + w / 2, y + h / 2, w - 20);
    });
  };
  draw();
  const frames = setInterval(draw, 100);

  const mixer = new AudioContext();
  const output = mixer.createMediaStreamDestination();
  const inputs = new Map<MediaStreamTrack, MediaStreamAudioSourceNode>();
  // Microphones are switched on, off and replaced during a lesson.
  const mix = () => {
    const wanted = new Set(sources.audio().filter((t): t is MediaStreamTrack => t?.readyState === "live"));
    for (const [track, node] of inputs) if (!wanted.has(track)) { node.disconnect(); inputs.delete(track); }
    for (const track of wanted) if (!inputs.has(track)) {
      const node = mixer.createMediaStreamSource(new MediaStream([track]));
      node.connect(output);
      inputs.set(track, node);
    }
    if (mixer.state === "suspended") void mixer.resume().catch(() => {});
  };
  mix();
  const wiring = setInterval(mix, 1000);

  const queue: { kind: "video" | "audio"; blob: Blob; offset: number }[] = [];
  const offsets = { video: 0, audio: 0 };
  let failed = false;
  let sending: Promise<void> | null = null;
  async function drain() {
    for (let tries = 0; queue.length && !failed; ) {
      const { kind, blob, offset } = queue[0];
      try {
        await apiUpload(base + "/chunks", blob, { part, kind, offset });
        queue.shift();
        tries = 0;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : 0;
        // Refusals are final. Network errors and overload are retried for about five minutes.
        if ((status >= 400 && status < 500 && status !== 429) || ++tries > 60) {
          failed = true;
          stop();
          onProblem(error);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  }
  function push(kind: "video" | "audio", blob: Blob) {
    if (!blob.size || failed) return;
    queue.push({ kind, blob, offset: offsets[kind] });
    offsets[kind] += blob.size;
    sending ??= drain().finally(() => { sending = null; });
  }
  const picture = canvas.captureStream(10);
  const recorders = [
    { kind: "video" as const, recorder: new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...output.stream.getAudioTracks()]), { mimeType: VIDEO, videoBitsPerSecond: 400_000, audioBitsPerSecond: 32_000 }) },
    { kind: "audio" as const, recorder: new MediaRecorder(output.stream, { mimeType: AUDIO, audioBitsPerSecond: 24_000 }) },
  ];
  const ended = recorders.map(({ kind, recorder }) => new Promise<void>((resolve) => {
    recorder.ondataavailable = (event) => push(kind, event.data);
    recorder.onstop = () => resolve();
    recorder.start(10_000);
  }));
  let finished: Promise<void> | null = null;
  /** Resolves once everything recorded so far has reached the server. */
  function stop() {
    finished ??= (async () => {
      for (const { recorder } of recorders) if (recorder.state !== "inactive") recorder.stop();
      await Promise.all(ended);
      clearInterval(frames);
      clearInterval(wiring);
      picture.getTracks().forEach((track) => track.stop());
      void mixer.close();
      while (sending) await sending;
      await apiMutate(base + "/finish", "POST").catch(() => {});
    })();
    return finished;
  }
  return { stop };
}

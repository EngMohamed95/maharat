"use client";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { apiGet, apiMutate } from "../lib/api";
import { apiUpload, explain, fileUrl } from "../lib/platform";
import { useText } from "./ui";

type Tool = "pen" | "line" | "box" | "text" | "erase";
/** Points are fractions of the page width, so both screens draw the same thing at any size. */
type Stroke = { id: string; page: number; tool: "pen" | "line" | "box" | "text"; color: string; width: number; points: number[]; text?: string };
type State = { strokes: Stroke[]; page: number; pages: number; pdf: string | null };
type Op =
  | { t: "add"; s: Stroke } | { t: "del"; ids: string[] } | { t: "page"; page: number; pages: number }
  | { t: "pdf"; id: string | null } | { t: "state"; state: State } | { t: "part"; i: number; n: number; d: string };

const COLORS = ["#0f172a", "#dc2626", "#2563eb", "#059669", "#d97706"];
const MAX_STROKES = 3000;
const PART = 15000;
const empty: State = { strokes: [], page: 1, pages: 1, pdf: null };
const isColor = (value: unknown) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Everything from the other browser is checked before it is drawn. */
function readStroke(value: unknown): Stroke | null {
  const s = value as Stroke;
  if (!s || typeof s.id !== "string" || s.id.length > 40 || !Number.isInteger(s.page) || !["pen", "line", "box", "text"].includes(s.tool)) return null;
  if (!isColor(s.color) || !(s.width > 0 && s.width < 0.1) || !Array.isArray(s.points) || s.points.length > 1000 || !s.points.every((n) => Number.isFinite(n))) return null;
  return { id: s.id, page: s.page, tool: s.tool, color: s.color, width: s.width, points: s.points, ...(typeof s.text === "string" ? { text: s.text.slice(0, 300) } : {}) };
}
function readState(value: unknown): State | null {
  const s = value as State;
  if (!s || !Array.isArray(s.strokes)) return null;
  const pages = Math.min(500, Math.max(1, Math.floor(s.pages) || 1));
  return {
    strokes: s.strokes.slice(0, MAX_STROKES).map(readStroke).filter((x): x is Stroke => !!x), pages,
    page: Math.min(pages, Math.max(1, Math.floor(s.page) || 1)), pdf: typeof s.pdf === "string" && /^[0-9a-f-]{36}$/.test(s.pdf) ? s.pdf : null,
  };
}

function paint(context: CanvasRenderingContext2D, stroke: Stroke, scale: number) {
  const p = stroke.points;
  context.strokeStyle = context.fillStyle = stroke.color;
  context.lineWidth = Math.max(1, stroke.width * scale);
  context.lineCap = context.lineJoin = "round";
  if (stroke.tool === "text") {
    context.font = `600 ${stroke.width * scale * 6}px "IBM Plex Sans Arabic", sans-serif`;
    context.textAlign = /[\u0600-\u06ff]/.test(stroke.text ?? "") ? "right" : "left";
    context.fillText(stroke.text ?? "", p[0] * scale, p[1] * scale);
    return;
  }
  context.beginPath();
  if (stroke.tool === "box") context.rect(p[0] * scale, p[1] * scale, (p[2] - p[0]) * scale, (p[3] - p[1]) * scale);
  else {
    context.moveTo(p[0] * scale, p[1] * scale);
    if (p.length === 2) context.lineTo(p[0] * scale + 0.1, p[1] * scale);
    for (let i = 2; i < p.length; i += 2) context.lineTo(p[i] * scale, p[i + 1] * scale);
  }
  context.stroke();
}
function near(stroke: Stroke, x: number, y: number) {
  const p = stroke.points;
  const reach = 0.012;
  if (stroke.tool === "text") return Math.abs(p[1] - y) < 0.03 && Math.abs(p[0] - x) < 0.15;
  const path = stroke.tool === "box" ? [p[0], p[1], p[2], p[1], p[2], p[3], p[0], p[3], p[0], p[1]] : p;
  if (path.length === 2) return Math.hypot(path[0] - x, path[1] - y) < reach;
  for (let i = 0; i + 3 < path.length; i += 2) {
    const [ax, ay, bx, by] = path.slice(i, i + 4);
    const length = (bx - ax) ** 2 + (by - ay) ** 2;
    const at = length ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length)) : 0;
    if (Math.hypot(ax + at * (bx - ax) - x, ay + at * (by - ay) - y) < reach) return true;
  }
  return false;
}

/**
 * Shared whiteboard. Drawing travels directly between the two browsers; the tutor's page also saves it,
 * so the tutor's copy is the one that counts after a reconnect.
 */
export function Board({ lessonId, studentId, tutor, channel, visible, onActivity, canvasRef }: {
  lessonId?: string; studentId?: string; tutor: boolean; channel: RTCDataChannel | null; visible: boolean; onActivity: () => void; canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const tx = useText();
  const stage = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLCanvasElement | null>(null);
  const state = useRef<State>(empty);
  const draft = useRef<Stroke | null>(null);
  const pointer = useRef<number | null>(null);
  const mine = useRef<string[]>([]);
  const dirty = useRef(false);
  const pdf = useRef<{ id: string; doc: PDFDocumentProxy } | null>(null);
  const ratio = useRef(3 / 4);
  const [, redraw] = useState(0);
  const [loaded, setLoaded] = useState(!lessonId);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(0.003);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [boxWidth, setBoxWidth] = useState(0);
  const open = channel?.readyState === "open";
  const activity = useRef(onActivity);
  activity.current = onActivity;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (under.current) context.drawImage(under.current, 0, 0, canvas.width, canvas.height);
    for (const stroke of state.current.strokes) if (stroke.page === state.current.page && stroke.id !== draft.current?.id) paint(context, stroke, canvas.width);
    if (draft.current) paint(context, draft.current, canvas.width);
  }, [canvasRef]);

  const send = useCallback((op: Op) => {
    if (channel?.readyState !== "open") return;
    const text = JSON.stringify(op);
    if (text.length <= PART) return channel.send(text);
    // Browsers limit the size of one message, so a large board travels in pieces.
    const n = Math.ceil(text.length / PART);
    for (let i = 0; i < n; i++) channel.send(JSON.stringify({ t: "part", i, n, d: text.slice(i * PART, (i + 1) * PART) } satisfies Op));
  }, [channel]);

  const update = useCallback((patch: Partial<State>) => {
    state.current = { ...state.current, ...patch };
    dirty.current = true;
    redraw((n) => n + 1);
  }, []);

  /** Draws the current PDF page underneath, or clears it for a blank page. */
  const page = `${state.current.pdf}:${state.current.page}`;
  useEffect(() => {
    if (!visible || !boxWidth) return;
    let stopped = false;
    let task: RenderTask | undefined;
    async function run() {
      const canvas = canvasRef.current!;
      const pixels = Math.round(boxWidth * Math.min(2, devicePixelRatio || 1));
      const id = state.current.pdf;
      let background: HTMLCanvasElement | null = null;
      let shape = 3 / 4;
      if (id) {
        setNote("");
        try {
          if (pdf.current?.id !== id) {
            const library = await import("pdfjs-dist");
            library.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
            const doc = await library.getDocument({ url: fileUrl(id), withCredentials: true }).promise;
            void pdf.current?.doc.loadingTask.destroy();
            pdf.current = { id, doc };
          }
          if (stopped) return;
          const doc = pdf.current!.doc;
          if (tutor && state.current.pages !== doc.numPages) {
            update({ pages: doc.numPages });
            send({ t: "page", page: state.current.page, pages: doc.numPages });
          }
          const sheet = await doc.getPage(Math.min(doc.numPages, state.current.page));
          if (stopped) return;
          const base = sheet.getViewport({ scale: 1 });
          const viewport = sheet.getViewport({ scale: pixels / base.width });
          shape = base.height / base.width;
          background = document.createElement("canvas");
          background.width = pixels;
          background.height = Math.round(pixels * shape);
          task = sheet.render({ canvas: background, viewport });
          await task.promise;
        } catch (error) {
          if (stopped || (error as Error).name === "RenderingCancelledException") return;
          background = null;
          setNote(tx("تعذّر فتح ملف PDF.", "Could not open the PDF."));
        }
      }
      if (stopped) return;
      ratio.current = shape;
      under.current = background;
      canvas.width = pixels;
      canvas.height = Math.round(pixels * shape);
      draw();
    }
    void run();
    return () => { stopped = true; task?.cancel(); };
  }, [page, boxWidth, visible, canvasRef, draw, send, tutor, update]);
  useEffect(draw);
  useEffect(() => () => void pdf.current?.doc.loadingTask.destroy(), []);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The saved board comes first, so a tutor who reloads does not wipe it for the student.
  useEffect(() => {
    if (!lessonId) return;
    let stopped = false;
    apiGet<{ data: string | null }>(`/lesson-tools/${lessonId}/board`)
      .then(({ data }) => {
        const saved = data && readState(JSON.parse(data));
        if (!stopped && saved && !state.current.strokes.length && !state.current.pdf) {
          state.current = saved;
          redraw((n) => n + 1);
        }
      })
      .catch(() => {})
      .finally(() => { if (!stopped) setLoaded(true); });
    return () => { stopped = true; };
  }, [lessonId]);

  useEffect(() => {
    if (!lessonId || !tutor || !loaded) return;
    const save = () => {
      if (!dirty.current) return;
      dirty.current = false;
      apiMutate(`/lesson-tools/${lessonId}/board`, "PUT", { data: JSON.stringify(state.current) }).catch(() => { dirty.current = true; });
    };
    const timer = setInterval(save, 6000);
    return () => { clearInterval(timer); save(); };
  }, [lessonId, tutor, loaded]);

  useEffect(() => {
    if (!channel) return;
    let parts: string[] = [];
    const sync = () => {
      redraw((n) => n + 1);
      if (tutor && loaded && channel.readyState === "open") send({ t: "state", state: state.current });
    };
    function apply(op: Op) {
      const now = state.current;
      if (op.t === "add") {
        const stroke = readStroke(op.s);
        if (!stroke) return;
        const at = now.strokes.findIndex((s) => s.id === stroke.id);
        if (at < 0 && now.strokes.length >= MAX_STROKES) return;
        update({ strokes: at < 0 ? [...now.strokes, stroke] : now.strokes.map((s, i) => (i === at ? stroke : s)) });
        activity.current();
      } else if (op.t === "del" && Array.isArray(op.ids)) {
        const gone = new Set(op.ids);
        update({ strokes: now.strokes.filter((s) => !gone.has(s.id)) });
      } else if (tutor) {
        return; // Pages and files are controlled by the tutor only.
      } else if (op.t === "page") {
        const next = readState({ ...now, page: op.page, pages: op.pages });
        if (next) update({ page: next.page, pages: next.pages });
      } else if (op.t === "pdf") {
        const next = readState({ ...now, pdf: op.id });
        if (next) update({ pdf: next.pdf, page: 1, pages: 1, strokes: [] });
        activity.current();
      } else if (op.t === "state") {
        const next = readState(op.state);
        if (!next) return;
        update(next);
        if (next.strokes.length || next.pdf) activity.current();
      }
    }
    const receive = (event: MessageEvent) => {
      if (typeof event.data !== "string" || event.data.length > PART * 2 + 100) return;
      try {
        let op = JSON.parse(event.data) as Op;
        if (op.t === "part") {
          if (op.i === 0) parts = [];
          if (op.i !== parts.length || op.n > 400) return;
          parts.push(op.d);
          if (parts.length < op.n) return;
          op = JSON.parse(parts.join("")) as Op;
          parts = [];
        }
        apply(op);
      } catch {
        // Not a board message.
      }
    };
    channel.addEventListener("open", sync);
    channel.addEventListener("close", sync);
    channel.addEventListener("message", receive);
    sync();
    return () => {
      channel.removeEventListener("open", sync);
      channel.removeEventListener("close", sync);
      channel.removeEventListener("message", receive);
    };
  }, [channel, tutor, loaded, send, update]);

  const usable = loaded && (tutor || open || !lessonId);
  function add(stroke: Stroke) {
    if (state.current.strokes.length >= MAX_STROKES) return setNote(tx("السبورة ممتلئة. امسح الصفحة للمتابعة.", "The board is full. Clear a page to continue."));
    mine.current.push(stroke.id);
    update({ strokes: [...state.current.strokes, stroke] });
    send({ t: "add", s: stroke });
  }
  function remove(ids: string[]) {
    if (!ids.length) return;
    const gone = new Set(ids);
    update({ strokes: state.current.strokes.filter((s) => !gone.has(s.id)) });
    send({ t: "del", ids });
  }
  function place(event: PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const round = (n: number) => Math.round(n * 10000) / 10000;
    return [round((event.clientX - box.left) / box.width), round((event.clientY - box.top) / box.width)];
  }
  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (!usable || pointer.current !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    const [x, y] = place(event);
    if (tool === "text") {
      const text = prompt(tx("اكتب النص", "Enter text"))?.trim();
      if (text) add({ id: crypto.randomUUID(), page: state.current.page, tool, color, width: Math.max(width, 0.004), points: [x, y], text: text.slice(0, 300) });
      return;
    }
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool !== "erase") draft.current = { id: crypto.randomUUID(), page: state.current.page, tool, color, width, points: tool === "pen" ? [x, y] : [x, y, x, y] };
    else erase(x, y);
    draw();
  }
  function erase(x: number, y: number) {
    remove(state.current.strokes.filter((s) => s.page === state.current.page && near(s, x, y)).map((s) => s.id));
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId !== pointer.current) return;
    const [x, y] = place(event);
    if (tool === "erase") return erase(x, y);
    const stroke = draft.current;
    if (!stroke) return;
    if (stroke.tool === "pen") {
      const last = stroke.points.slice(-2);
      if (Math.hypot(last[0] - x, last[1] - y) < 0.002) return;
      stroke.points.push(x, y);
      // Long lines are sent in sections, so the other side sees them while they are drawn.
      if (stroke.points.length >= 60) {
        draft.current = { ...stroke, id: crypto.randomUUID(), points: [x, y] };
        add(stroke);
      }
    } else stroke.points.splice(2, 2, x, y);
    draw();
  }
  function up(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    const stroke = draft.current;
    draft.current = null;
    if (stroke) add(stroke);
  }
  function go(to: number, pages = state.current.pages) {
    update({ page: to, pages });
    send({ t: "page", page: to, pages });
  }
  async function choose(file: File | undefined) {
    if (!file || !studentId) return;
    if (state.current.strokes.length && !confirm(tx("فتح ملف جديد يمسح السبورة الحالية. متابعة؟", "Opening a file clears the current board. Continue?"))) return;
    setBusy(true);
    setNote("");
    try {
      const { id, mime } = await apiUpload<{ id: string; mime: string }>("/files", file, { purpose: "LIBRARY", studentId });
      if (mime !== "application/pdf") throw new Error();
      update({ pdf: id, page: 1, pages: 1, strokes: [] });
      send({ t: "pdf", id });
    } catch (error) {
      setNote(explain(error));
    } finally {
      setBusy(false);
    }
  }

  const tools: [Tool, string, string][] = [["pen", "✎", tx("قلم", "Pen")], ["line", "╱", tx("خط", "Line")], ["box", "▭", tx("مستطيل", "Rectangle")], ["text", "T", tx("نص", "Text")], ["erase", "⌫", tx("ممحاة", "Eraser")]];
  const button = "grid h-10 min-w-10 place-items-center rounded-lg px-2 text-sm font-bold text-ink hover:bg-slate-200 aria-pressed:bg-teal aria-pressed:text-white disabled:opacity-40";
  const { page: current, pages } = state.current;
  return (
    <section className={visible ? "board min-w-0 rounded-3xl bg-slate-100 p-3" : "hidden"} aria-label={tx("السبورة", "Whiteboard")}>
      <div className="mb-3 flex flex-wrap items-center gap-1" role="toolbar" aria-label={tx("أدوات السبورة", "Whiteboard tools")}>
        {tools.map(([key, sign, name]) => <button key={key} className={button} title={name} aria-label={name} aria-pressed={tool === key} onClick={() => setTool(key)}>{sign}</button>)}
        <span className="mx-1 flex gap-1">{COLORS.map((value) => <button key={value} aria-label={tx("لون ", "Color ") + value} aria-pressed={color === value} className="h-7 w-7 rounded-full border-2 border-white aria-pressed:ring-2 aria-pressed:ring-teal" style={{ background: value }} onClick={() => setColor(value)} />)}</span>
        <select className="h-10 rounded-lg bg-white px-2 text-sm text-ink" aria-label={tx("السُمك", "Thickness")} value={width} onChange={(e) => setWidth(Number(e.target.value))}><option value={0.003}>{tx("رفيع", "Thin")}</option><option value={0.006}>{tx("متوسط", "Medium")}</option><option value={0.014}>{tx("عريض", "Thick")}</option></select>
        <button className={button} disabled={!usable} onClick={() => { let id: string | undefined; while ((id = mine.current.pop())) if (state.current.strokes.some((s) => s.id === id)) return remove([id]); }}>{tx("تراجع", "Undo")}</button>
        <button className={button} disabled={!usable} onClick={() => { if (confirm(tx("مسح هذه الصفحة؟", "Clear this page?"))) remove(state.current.strokes.filter((s) => s.page === current).map((s) => s.id)); }}>{tx("مسح", "Clear")}</button>
        <span className="ms-auto flex items-center gap-1 text-sm text-ink">
          {tutor && <button className={button} disabled={current <= 1} aria-label={tx("الصفحة السابقة", "Previous page")} onClick={() => go(current - 1)}>‹</button>}
          <bdi dir="ltr">{current} / {pages}</bdi>
          {tutor && <button className={button} disabled={current >= pages} aria-label={tx("الصفحة التالية", "Next page")} onClick={() => go(current + 1)}>›</button>}
          {tutor && !state.current.pdf && <button className={button} disabled={pages >= 50} onClick={() => go(pages + 1, pages + 1)}>{tx("صفحة جديدة", "New page")}</button>}
          {tutor && studentId && <label className={button + " cursor-pointer bg-white"}>{busy ? tx("جارٍ الرفع…", "Uploading…") : tx("فتح PDF", "Open PDF")}<input type="file" className="sr-only" accept="application/pdf,.pdf" disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void choose(file); }} /></label>}
          {tutor && state.current.pdf && <button className={button} onClick={() => { if (!confirm(tx("إغلاق الملف ومسح السبورة؟", "Close the file and clear the board?"))) return; update({ pdf: null, page: 1, pages: 1, strokes: [] }); send({ t: "pdf", id: null }); }}>{tx("إغلاق الملف", "Close file")}</button>}
        </span>
      </div>
      {(note || !usable) && <p role="status" className="mb-2 text-sm font-bold text-amber-800">{note || tx("السبورة تعمل بعد اتصال الطرفين.", "The board works once both sides connect.")}</p>}
      <div ref={stage} className="mx-auto w-full max-w-[1100px]">
        <canvas ref={canvasRef} className={"block w-full touch-none rounded-xl bg-white shadow " + (tool === "erase" ? "cursor-cell" : "cursor-crosshair")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
    </section>
  );
}

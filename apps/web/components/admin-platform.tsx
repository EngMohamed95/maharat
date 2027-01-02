"use client";
import { FormEvent, useState } from "react";
import { Banknote, Clock, Repeat, Scale } from "lucide-react";
import { apiGet, apiMutate, formatDateTime, formatMoney } from "../lib/api";
import { fileUrl, useLoad, type Money } from "../lib/platform";
import { FilterTabs } from "./admin-page";
import { Panel, StatCard } from "./dashboard-shell";
import { Badge, danger, Empty, field, Loaded, primary, quiet, Row, rows, useAction } from "./platform-ui";
import { DataTable, useText } from "./ui";
import { total, usePayoutLabels } from "./wallet";
import { StatusBadge } from "./verification";

type Person = { id: string; displayName: string; email: string };
type Period = { month: Money[]; all: Money[] };
type Metrics = {
  commission: Period; subscriptions: Period; couponCost: Money[]; streamingMinutes: { month: number; all: number };
  freeMonth: { started: number; converted: number; percent: number | null }; activeSubscribers: number; openDisputes: number; pendingDocuments: number; pendingPayouts: number;
};
const hours = (minutes: number) => (minutes / 60).toFixed(1);

export function AdminMetrics() {
  const tx = useText();
  const { data, reload } = useLoad<Metrics>("/admin/metrics");
  return (
    <Loaded data={data} reload={reload}>
      {(m) => (
        <div className="kpis mt-4">
          <StatCard icon={Banknote} label={tx("العمولات (30 يومًا)", "Commission (30 days)")} value={total(m.commission.month)} detail={tx("الإجمالي ", "All time ") + total(m.commission.all) + (m.couponCost.length ? tx(" · خصومات ", " · discounts ") + total(m.couponCost) : "")} />
          <StatCard icon={Repeat} label={tx("الاشتراكات (30 يومًا)", "Subscriptions (30 days)")} value={total(m.subscriptions.month)} detail={`${m.activeSubscribers} ${tx("مشترك حالي", "active")} · ${tx("الإجمالي ", "all time ")}${total(m.subscriptions.all)}`} />
          <StatCard icon={Scale} label={tx("التحويل من الشهر المجاني", "Free month conversion")} value={m.freeMonth.percent === null ? "—" : m.freeMonth.percent + "%"} detail={tx(`${m.freeMonth.converted} من ${m.freeMonth.started} اشتركوا`, `${m.freeMonth.converted} of ${m.freeMonth.started} subscribed`)} />
          <StatCard icon={Clock} label={tx("ساعات البث (30 يومًا)", "Streaming hours (30 days)")} value={hours(m.streamingMinutes.month)} detail={tx("لكل المشاركين · الإجمالي ", "Across participants · all time ") + hours(m.streamingMinutes.all)} />
        </div>
      )}
    </Loaded>
  );
}

type Status = "PENDING" | "VERIFIED" | "REJECTED";
type Queue = {
  documents: { id: string; type: string; status: Status; uploadedAt: string; tutor: Person; file: { id: string; name: string } | null }[];
  videos: { tutorId: string; url: string; status: Status; tutor: Person }[];
};
export function AdminVerification() {
  const tx = useText();
  const [status, setStatus] = useState<Status>("PENDING");
  const { data, reload } = useLoad<Queue>("/admin/verification?status=" + status);
  const { busy, run, status: result } = useAction();
  const buttons = (path: string, current: Status) => (
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge status={current} />
      {current !== "VERIFIED" && <button className={quiet} disabled={busy} onClick={() => run(async () => { await apiMutate(path, "PATCH", { status: "VERIFIED" }); await reload(); })}>{tx("اعتماد", "Approve")}</button>}
      {current !== "REJECTED" && <button className={danger} disabled={busy} onClick={() => run(async () => { await apiMutate(path, "PATCH", { status: "REJECTED" }); await reload(); })}>{tx("رفض", "Decline")}</button>}
    </div>
  );
  return (
    <div className="grid gap-6">
      <FilterTabs value={status} onChange={setStatus} options={[["PENDING", tx("قيد المراجعة", "Pending")], ["VERIFIED", tx("معتمدة", "Approved")], ["REJECTED", tx("مرفوضة", "Declined")]]} />
      <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{tx("مراجعة الهوية يدوية: لا توجد خدمة فحص آلي مربوطة بالمنصة بعد.", "Identity review is manual: no automatic checking service is connected yet.")}</p>
      {result}
      <Loaded data={data} reload={reload}>
        {(queue) => (
          <>
            <Panel title={tx("الهويات والشهادات", "Identities and certificates")}>
              {queue.documents.length ? <ul className={rows}>{queue.documents.map((row) => (
                <Row key={row.id}>
                  <div className="min-w-0"><strong><bdi>{row.tutor.displayName}</bdi></strong> <small className="text-ink/60">{row.tutor.email}</small>
                    <p className="text-sm">{row.type === "IDENTITY" ? tx("هوية", "Identity") : row.type === "CERTIFICATE" ? tx("شهادة", "Certificate") : row.type} · {formatDateTime(row.uploadedAt)}{" "}
                      {row.file ? <a className="font-bold text-teal" href={fileUrl(row.file.id)} target="_blank" rel="noopener noreferrer"><bdi>{row.file.name}</bdi></a> : tx("الملف غير متاح", "file unavailable")}</p></div>
                  {buttons("/admin/verification/documents/" + row.id, row.status)}
                </Row>))}</ul> : <Empty>{tx("لا توجد مستندات.", "No documents.")}</Empty>}
            </Panel>
            <Panel title={tx("الفيديوهات التعريفية", "Intro videos")}>
              {queue.videos.length ? <ul className="grid gap-5 md:grid-cols-2">{queue.videos.map((row) => (
                <li key={row.tutorId} className="grid gap-3"><strong><bdi>{row.tutor.displayName}</bdi></strong><IntroVideo url={row.url} name={row.tutor.displayName} />{buttons("/admin/verification/videos/" + row.tutorId, row.status)}</li>))}</ul> : <Empty>{tx("لا توجد فيديوهات.", "No videos.")}</Empty>}
            </Panel>
          </>
        )}
      </Loaded>
    </div>
  );
}
export function IntroVideo({ url, name }: { url: string; name: string }) {
  const tx = useText();
  return <iframe className="aspect-video w-full rounded-2xl bg-ink" src={url} title={tx("فيديو تعريفي · ", "Intro video · ") + name} loading="lazy" allow="fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
}

type Finance = {
  escrow: Record<"upcoming" | "packages" | "waiting" | "ready", Money[]>; escrowHours: number;
  payouts: { id: string; status: string; amountMinor: number; currency: string; providerReference: string | null; createdAt: string; paidAt: string | null; tutor: Person; _count: { items: number } }[];
  refunds: { id: string; number: number; amountMinor: number; currency: string; provider: string; refundReason: string | null; user: Person }[];
};
export function AdminFinance() {
  const tx = useText();
  const { data, reload } = useLoad<Finance>("/admin/finance");
  const { busy, run, status } = useAction();
  return (
    <Loaded data={data} reload={reload}>
      {(f) => (
        <div className="grid gap-6">
          <div className="kpis">
            <StatCard icon={Banknote} label={tx("دروس مدفوعة لم تتم", "Paid, not taught yet")} value={total(f.escrow.upcoming)} detail={tx("محجوز حتى إتمام الدرس", "Held until the lesson")} />
            <StatCard icon={Banknote} label={tx("رصيد باقات غير مستخدم", "Unused package lessons")} value={total(f.escrow.packages)} detail={tx("مدفوع مقدمًا من الطلاب", "Prepaid by students")} />
            <StatCard icon={Clock} label={tx("داخل مهلة الاعتراض", "In dispute window")} value={total(f.escrow.waiting)} detail={tx(`مستحقات معلّقة ${f.escrowHours} ساعة`, `Tutor share on hold for ${f.escrowHours}h`)} />
            <StatCard icon={Scale} label={tx("جاهز للتحويل", "Ready to pay out")} value={total(f.escrow.ready)} detail={tx("لم يُطلب تحويله بعد", "No payout created yet")} />
          </div>
          <Panel title={tx("تحويلات المعلّمين", "Tutor payouts")} action={<button className={primary} disabled={busy} onClick={() => run(async () => { const { created } = await apiMutate<{ created: number }>("/admin/payouts/run", "POST"); await reload(); return tx(`تم تجهيز ${created} تحويل.`, `${created} payout(s) prepared.`); })}>{tx("تجهيز كل المستحقات", "Prepare all payouts")}</button>}>
            {status}
            {f.payouts.length ? <ul className={rows}>{f.payouts.map((row) => <PayoutRow key={row.id} row={row} reload={reload} />)}</ul> : <Empty>{tx("لا توجد تحويلات.", "No payouts.")}</Empty>}
          </Panel>
          {f.refunds.length > 0 && (
            <Panel title={tx("مبالغ جارٍ ردها", "Refunds in progress")} hint={tx("تُعاد المحاولة تلقائيًا", "Retried automatically")}>
              <ul className={rows}>{f.refunds.map((row) => <Row key={row.id}><span><bdi>#{row.number}</bdi> · {row.user.displayName} · {row.refundReason}</span><b>{formatMoney(row.amountMinor, row.currency)}</b></Row>)}</ul>
            </Panel>
          )}
        </div>
      )}
    </Loaded>
  );
}
function PayoutRow({ row, reload }: { row: Finance["payouts"][number]; reload: () => Promise<void> }) {
  const tx = useText();
  const labels = usePayoutLabels();
  const { busy, run, status } = useAction();
  const [account, setAccount] = useState<{ holder: string; bank: string; iban: string }>();
  const act = (action: string, reference?: string) => run(async () => { await apiMutate("/admin/payouts/" + row.id, "PATCH", { action, ...(reference ? { reference } : {}) }); await reload(); });
  return (
    <li className="grid gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><strong><bdi>{row.tutor.displayName}</bdi></strong> <b className="text-teal">{formatMoney(row.amountMinor, row.currency)}</b><p className="text-sm text-ink/60">{row._count.items} {tx("درس", "lesson(s)")} · {formatDateTime(row.paidAt ?? row.createdAt)}{row.providerReference && ` · ${row.providerReference}`}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={labels[row.status]?.[1]}>{labels[row.status]?.[0]}</Badge>
          {row.status === "PENDING" && <button className={quiet} disabled={busy} onClick={() => act("approve")}>{tx("اعتماد", "Approve")}</button>}
          {row.status === "PROCESSING" && <button className={quiet} disabled={busy} onClick={() => run(async () => setAccount(await apiGet("/admin/payouts/" + row.id + "/account")))}>{tx("بيانات الحساب", "Bank details")}</button>}
          {["PENDING", "PROCESSING"].includes(row.status) && <button className={danger} disabled={busy} onClick={() => { if (confirm(tx("إلغاء التحويل وإرجاع المبلغ لرصيد المعلّم؟", "Cancel and return the money to the tutor's balance?"))) void act("cancel"); }}>{tx("إلغاء", "Cancel")}</button>}
        </div>
      </div>
      {account && <p className="rounded-xl bg-sand p-3">{account.holder} · {account.bank}<br /><bdi dir="ltr" className="select-all font-bold">{account.iban}</bdi></p>}
      {row.status === "PROCESSING" && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void act("paid", String(new FormData(event.currentTarget).get("reference")).trim()); }}>
          <label className="min-w-0 flex-1 font-bold">{tx("رقم مرجع التحويل البنكي", "Bank transfer reference")}<input className={field} name="reference" required minLength={3} maxLength={200} /></label>
          <button className={primary} disabled={busy}>{tx("تم التحويل", "Mark as paid")}</button>
        </form>
      )}
      {status}
    </li>
  );
}

type Presence = { minutes: number; firstJoin: string | null; lastSeen: string | null };
type Dispute = {
  id: string; reason: string; details: string; status: "OPEN" | "REFUNDED" | "REJECTED"; resolution: string | null; createdAt: string;
  lesson: { id: string; startsAt: string; endsAt: string; status: string; priceMinor: number; currency: string; fromPackage: boolean; student: Person; tutor: Person };
  attendance: { student: Presence; tutor: Presence };
};
export function useReasons(): Record<string, string> {
  const tx = useText();
  return {
    TUTOR_ABSENT: tx("المعلّم لم يحضر", "Tutor did not attend"), TUTOR_LATE: tx("تأخير أو إنهاء مبكر", "Late or ended early"), TECHNICAL: tx("مشكلة تقنية", "Technical problem"),
    QUALITY: tx("جودة الدرس", "Lesson quality"), OTHER: tx("سبب آخر", "Other"),
  };
}
export function AdminDisputes() {
  const tx = useText();
  const [status, setStatus] = useState<Dispute["status"]>("OPEN");
  const { data, reload } = useLoad<Dispute[]>("/admin/disputes?status=" + status);
  return (
    <div className="grid gap-6">
      <FilterTabs value={status} onChange={setStatus} options={[["OPEN", tx("مفتوحة", "Open")], ["REFUNDED", tx("تم الاسترداد", "Refunded")], ["REJECTED", tx("مرفوضة", "Declined")]]} />
      <Loaded data={data} reload={reload}>{(list) => list.length ? <>{list.map((row) => <DisputeCard key={row.id} row={row} reload={reload} />)}</> : <Empty>{tx("لا توجد نزاعات.", "No disputes.")}</Empty>}</Loaded>
    </div>
  );
}
function DisputeCard({ row, reload }: { row: Dispute; reload: () => Promise<void> }) {
  const tx = useText();
  const reasons = useReasons();
  const { busy, run, status } = useAction();
  const [text, setText] = useState("");
  const { lesson } = row;
  const length = Math.round((Date.parse(lesson.endsAt) - Date.parse(lesson.startsAt)) / 60000);
  const decide = (refund: boolean) => run(async () => { await apiMutate("/admin/disputes/" + row.id, "PATCH", { refund, resolution: text }); await reload(); });
  return (
    <Panel title={reasons[row.reason] ?? row.reason} hint={formatMoney(lesson.priceMinor, lesson.currency) + (lesson.fromPackage ? tx(" · من باقة", " · from a package") : "")}>
      <p className="text-sm text-ink/60">{formatDateTime(lesson.startsAt)} · {length} {tx("دقيقة", "min")} · {lesson.student.displayName} ({lesson.student.email}) ← {lesson.tutor.displayName} ({lesson.tutor.email})</p>
      <p className="my-4 whitespace-pre-wrap break-words rounded-xl bg-sand p-4">{row.details}</p>
      <DataTable>
        <thead><tr>{[tx("سجل القاعة", "Classroom log"), tx("أول دخول", "First joined"), tx("آخر ظهور", "Last seen"), tx("مدة الحضور", "Time present")].map((name) => <th key={name}>{name}</th>)}</tr></thead>
        <tbody>{([[tx("الطالب", "Student"), row.attendance.student], [tx("المعلّم", "Tutor"), row.attendance.tutor]] as const).map(([name, side]) => <tr key={name}><td><b>{name}</b></td><td>{side.firstJoin ? formatDateTime(side.firstJoin) : tx("لم يدخل", "Never")}</td><td>{side.lastSeen ? formatDateTime(side.lastSeen) : "—"}</td><td>{side.minutes} {tx("دقيقة", "min")}</td></tr>)}</tbody>
      </DataTable>
      {row.status === "OPEN" ? (
        <div className="mt-4 grid gap-3">
          <label className="font-bold">{tx("سبب القرار (يظهر للطالب)", "Reason for the decision (shown to the student)")}<textarea className={field} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>
          {status}
          <div className="flex flex-wrap gap-2">
            <button className={primary} disabled={busy || text.trim().length < 5} onClick={() => decide(true)}>{lesson.fromPackage ? tx("إرجاع الدرس للباقة", "Return the lesson") : tx("رد المبلغ كاملًا", "Refund in full")}</button>
            <button className={danger} disabled={busy || text.trim().length < 5} onClick={() => decide(false)}>{tx("رفض الطلب", "Decline")}</button>
          </div>
        </div>
      ) : <p className="mt-4 font-bold">{row.resolution}</p>}
    </Panel>
  );
}

type Settings = {
  paymentsEnabled: boolean; commissionPercent: number; holdMinutes: number; escrowHours: number; minPayoutMinor: number; payoutWeekday: number;
  trialMaxMinutes: number; trialsPerStudent: number; freeDays: number; subscriptionRequired: boolean;
};
type Plan = { id: string; nameAr: string; nameEn: string; priceMinor: number; currency: string; days: number; isActive: boolean };
type AdminSettingsData = {
  settings: Settings; plans: Plan[]; currencies: string[]; provider: string | null; storage: boolean;
  coupons: { id: string; code: string; percent: number; purpose: string | null; maxRedemptions: number | null; expiresAt: string | null; isActive: boolean; _count: { checkouts: number } }[];
  subjects: { id: string; nameAr: string; nameEn: string; isActive: boolean; _count: { tutors: number } }[];
};
export function AdminSettings() {
  const tx = useText();
  const { data, reload } = useLoad<AdminSettingsData>("/admin/settings");
  return (
    <Loaded data={data} reload={reload}>
      {(all) => (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <Rules data={all} reload={reload} />
          <div className="grid min-w-0 gap-6"><Plans data={all} reload={reload} /><Coupons data={all} reload={reload} /><Subjects data={all} reload={reload} /></div>
          {!all.storage && <p className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-900 xl:col-span-2">{tx("رفع الملفات والتسجيلات متوقف: المتغير FILES_DIR غير مضبوط على الخادم.", "File uploads and recordings are off: FILES_DIR is not set on the server.")}</p>}
        </div>
      )}
    </Loaded>
  );
}
type Section = { data: AdminSettingsData; reload: () => Promise<void> };
function Rules({ data, reload }: Section) {
  const tx = useText();
  const [form, setForm] = useState(data.settings);
  const { busy, run, status } = useAction();
  const set = (patch: Partial<Settings>) => setForm((old) => ({ ...old, ...patch }));
  const number = (key: keyof Settings, label: string, min: number, max: number) => (
    <label>{label}<input className={field} type="number" required min={min} max={max} value={form[key] as number} onChange={(e) => set({ [key]: Number(e.target.value) })} /></label>
  );
  const days = [tx("الأحد", "Sunday"), tx("الاثنين", "Monday"), tx("الثلاثاء", "Tuesday"), tx("الأربعاء", "Wednesday"), tx("الخميس", "Thursday"), tx("الجمعة", "Friday"), tx("السبت", "Saturday")];
  function submit(event: FormEvent) {
    event.preventDefault();
    if (form.paymentsEnabled && !data.settings.paymentsEnabled && !confirm(tx("تفعيل الدفع يجعل الحجوزات الجديدة بأسعار المعلّمين بدل المجانية. متابعة؟", "New bookings will be charged at tutor prices instead of being free. Continue?"))) return;
    if (form.subscriptionRequired && !data.settings.subscriptionRequired && !confirm(tx("أي معلّم بدون اشتراك ساري سيختفي من الدليل. متابعة؟", "Tutors without a running subscription will disappear from the directory. Continue?"))) return;
    void run(async () => { await apiMutate("/admin/settings", "PUT", form); await reload(); return tx("تم حفظ الإعدادات.", "Settings saved."); });
  }
  return (
    <Panel title={tx("قواعد المنصة", "Platform rules")} hint={data.provider ? tx("بوابة الدفع: ", "Payments: ") + data.provider : tx("لا توجد بوابة دفع", "No payment provider")}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-5 font-bold">
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-teal" disabled={!data.provider && !form.paymentsEnabled} checked={form.paymentsEnabled} onChange={(e) => set({ paymentsEnabled: e.target.checked })} />{tx("تفعيل الدفع (بدونه كل الحجوزات مجانية)", "Turn payments on (otherwise every booking is free)")}</label>
          <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-teal" checked={form.subscriptionRequired} onChange={(e) => set({ subscriptionRequired: e.target.checked })} />{tx("اشتراك المعلّم شرط للظهور والحجز", "Tutors must subscribe to be listed")}</label>
          <div className="grid gap-4 sm:grid-cols-2">
            {number("commissionPercent", tx("عمولة المنصة %", "Commission %"), 0, 90)}
            {number("holdMinutes", tx("مهلة الدفع (دقيقة)", "Time to pay (minutes)"), 5, 120)}
            {number("escrowHours", tx("مهلة الاعتراض قبل إتاحة الرصيد (ساعة)", "Dispute window before release (hours)"), 0, 720)}
            <label>{tx("الحد الأدنى للسحب", "Minimum payout")}<input className={field} type="number" required min={0} max={100000} value={form.minPayoutMinor / 100} onChange={(e) => set({ minPayoutMinor: Math.round(Number(e.target.value) * 100) })} /></label>
            <label>{tx("تجهيز التحويلات تلقائيًا", "Prepare payouts automatically")}<select className={field} value={form.payoutWeekday} onChange={(e) => set({ payoutWeekday: Number(e.target.value) })}><option value={-1}>{tx("عند الطلب فقط", "On request only")}</option>{days.map((name, i) => <option key={i} value={i}>{tx("كل ", "Every ")}{name}</option>)}</select></label>
            {number("freeDays", tx("أيام التجربة المجانية للمعلّم", "Free days for new tutors"), 0, 365)}
            <label>{tx("أقصى مدة للدرس التجريبي", "Longest trial lesson")}<select className={field} value={form.trialMaxMinutes} onChange={(e) => set({ trialMaxMinutes: Number(e.target.value) })}>{[30, 60].map((n) => <option key={n} value={n}>{n} {tx("دقيقة", "min")}</option>)}</select></label>
            {number("trialsPerStudent", tx("دروس تجريبية لكل طالب (0 = بلا حد)", "Trials per student (0 = no limit)"), 0, 100)}
          </div>
          {status}
          <button className={primary}>{tx("حفظ القواعد", "Save rules")}</button>
        </fieldset>
      </form>
    </Panel>
  );
}
function Toggle({ active, busy, onClick }: { active: boolean; busy: boolean; onClick: () => void }) {
  const tx = useText();
  return <button className={active ? danger : quiet} disabled={busy} onClick={onClick}>{active ? tx("إيقاف", "Disable") : tx("تفعيل", "Enable")}</button>;
}
/** Form values as strings, with empty optional fields left out. */
const values = (form: HTMLFormElement) => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, String(value).trim()]).filter(([, value]) => value)) as Record<string, string>;

function Plans({ data, reload }: Section) {
  const tx = useText();
  const { busy, run, status } = useAction();
  const [edit, setEdit] = useState<Plan | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const v = values(target);
    void run(async () => {
      await apiMutate("/admin/plans" + (edit ? "/" + edit.id : ""), edit ? "PUT" : "POST", { nameAr: v.nameAr, nameEn: v.nameEn, price: Number(v.price), currency: v.currency, days: Number(v.days) });
      setEdit(null);
      target.reset();
      await reload();
      return tx("تم الحفظ.", "Saved.");
    });
  }
  return (
    <Panel title={tx("باقات اشتراك المعلّمين", "Tutor plans")}>
      <ul className={rows}>{data.plans.map((row) => <Row key={row.id}><div className={row.isActive ? "" : "opacity-50"}><strong>{tx(row.nameAr, row.nameEn)}</strong><p className="text-sm">{formatMoney(row.priceMinor, row.currency)} · {row.days} {tx("يومًا", "days")}</p></div>
        <div className="flex gap-2"><button className={quiet} onClick={() => setEdit(row)}>{tx("تعديل", "Edit")}</button><Toggle active={row.isActive} busy={busy} onClick={() => run(async () => { await apiMutate("/admin/plans/" + row.id, "PATCH", { isActive: !row.isActive }); await reload(); })} /></div></Row>)}</ul>
      <form key={edit?.id ?? "new"} onSubmit={submit} className="mt-4 grid gap-3 font-bold sm:grid-cols-2">
        <label>{tx("الاسم بالعربية", "Arabic name")}<input className={field} name="nameAr" required minLength={2} maxLength={100} defaultValue={edit?.nameAr} /></label>
        <label>{tx("الاسم بالإنجليزية", "English name")}<input className={field} name="nameEn" required minLength={2} maxLength={100} defaultValue={edit?.nameEn} /></label>
        <label>{tx("السعر", "Price")}<input className={field} name="price" type="number" required min={1} defaultValue={edit ? edit.priceMinor / 100 : ""} /></label>
        <label>{tx("العملة", "Currency")}<select className={field} name="currency" defaultValue={edit?.currency}>{data.currencies.map((code) => <option key={code}>{code}</option>)}</select></label>
        <label>{tx("المدة بالأيام", "Days")}<input className={field} name="days" type="number" required min={1} max={730} defaultValue={edit?.days ?? 30} /></label>
        <div className="flex items-end gap-2"><button className={primary} disabled={busy}>{edit ? tx("حفظ التعديل", "Save") : tx("إضافة باقة", "Add plan")}</button>{edit && <button type="button" className={quiet} onClick={() => setEdit(null)}>{tx("إلغاء", "Cancel")}</button>}</div>
      </form>
      {status}
    </Panel>
  );
}
function Coupons({ data, reload }: Section) {
  const tx = useText();
  const { busy, run, status } = useAction();
  const purposes: Record<string, string> = { BOOKING: tx("الدروس", "Lessons"), PACKAGE: tx("باقات الدروس", "Packages"), SUBSCRIPTION: tx("اشتراك المعلّم", "Subscriptions") };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const v = values(target);
    void run(async () => {
      await apiMutate("/admin/coupons", "POST", {
        code: v.code, percent: Number(v.percent), ...(v.purpose ? { purpose: v.purpose } : {}), ...(v.max ? { maxRedemptions: Number(v.max) } : {}),
        // Valid through the end of the chosen day.
        ...(v.expires ? { expiresAt: new Date(v.expires + "T23:59:59").toISOString() } : {}),
      });
      target.reset();
      await reload();
      return tx("تمت إضافة الكود.", "Code added.");
    });
  }
  return (
    <Panel title={tx("أكواد الخصم", "Discount codes")} hint={tx("الخصم على حساب المنصة", "Paid for by the platform")}>
      <ul className={rows}>{data.coupons.map((row) => <Row key={row.id}><div className={row.isActive ? "" : "opacity-50"}><strong dir="ltr">{row.code}</strong> −{row.percent}%<p className="text-sm text-ink/60">{row.purpose ? purposes[row.purpose] : tx("كل المدفوعات", "Everything")} · {tx("استُخدم ", "used ")}{row._count.checkouts}{row.maxRedemptions ? "/" + row.maxRedemptions : ""}{row.expiresAt && ` · ${tx("حتى ", "until ")}${formatDateTime(row.expiresAt)}`}</p></div>
        <Toggle active={row.isActive} busy={busy} onClick={() => run(async () => { await apiMutate("/admin/coupons/" + row.id, "PATCH", { isActive: !row.isActive }); await reload(); })} /></Row>)}</ul>
      <form onSubmit={submit} className="mt-4 grid gap-3 font-bold sm:grid-cols-2">
        <label>{tx("الكود", "Code")}<input className={field} dir="ltr" name="code" required pattern="[A-Za-z0-9_\-]{3,40}" /></label>
        <label>{tx("الخصم %", "Discount %")}<input className={field} name="percent" type="number" required min={1} max={100} /></label>
        <label>{tx("يسري على", "Applies to")}<select className={field} name="purpose"><option value="">{tx("كل المدفوعات", "Everything")}</option>{Object.entries(purposes).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label>{tx("أقصى عدد استخدامات", "Maximum uses")}<input className={field} name="max" type="number" min={1} /></label>
        <label>{tx("ينتهي في", "Ends on")}<input className={field} name="expires" type="date" /></label>
        <div className="flex items-end"><button className={primary} disabled={busy}>{tx("إضافة كود", "Add code")}</button></div>
      </form>
      {status}
    </Panel>
  );
}
function Subjects({ data, reload }: Section) {
  const tx = useText();
  const { busy, run, status } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    void run(async () => { await apiMutate("/admin/subjects", "POST", values(target)); target.reset(); await reload(); });
  }
  return (
    <Panel title={tx("التخصصات", "Subjects")}>
      <ul className={rows + " max-h-80 overflow-y-auto"}>{data.subjects.map((row) => <Row key={row.id}><span className={row.isActive ? "" : "opacity-50"}>{row.nameAr} · {row.nameEn} <small className="text-ink/60">({row._count.tutors})</small></span><Toggle active={row.isActive} busy={busy} onClick={() => run(async () => { await apiMutate("/admin/subjects/" + row.id, "PATCH", { isActive: !row.isActive }); await reload(); })} /></Row>)}</ul>
      <form onSubmit={submit} className="mt-4 grid items-end gap-3 font-bold sm:grid-cols-3">
        <label>{tx("بالعربية", "Arabic")}<input className={field} name="nameAr" required minLength={2} maxLength={100} /></label>
        <label>{tx("بالإنجليزية", "English")}<input className={field} name="nameEn" required minLength={2} maxLength={100} /></label>
        <button className={primary} disabled={busy}>{tx("إضافة", "Add")}</button>
      </form>
      {status}
    </Panel>
  );
}

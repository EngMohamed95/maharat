"use client";
import { FormEvent, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { apiMutate, formatMoney } from "../lib/api";
import { useLoad } from "../lib/platform";
import { Panel } from "./dashboard-shell";
import { Badge, Empty, field, Loaded, primary, Row, rows, useAction } from "./platform-ui";
import { useText } from "./ui";

export type Subject = { id: string; nameAr: string; nameEn: string };
export type Market = { paymentsEnabled: boolean; subscriptionRequired: boolean; freeDays: number; trialMaxMinutes: number; subjects: Subject[] };
type Pack = { id: string; lessons: number; minutes: number; discountPercent: number; priceMinor: number };
type Offer = {
  hourlyRate: number; currency: string; currencies: string[]; trialEnabled: boolean; trialMinutes: number; trialPrice: number;
  introVideoUrl: string; introVideoStatus: string | null; subjects: string[]; packages: Pack[];
};

export function Pricing() {
  const offer = useLoad<Offer>("/market/offer");
  const market = useLoad<Market>("/market");
  return (
    <Loaded data={offer.data && market.data ? { offer: offer.data, market: market.data } : offer.data === null || market.data === null ? null : undefined} reload={() => { void offer.reload(); void market.reload(); }}>
      {(data) => <PricingForms {...data} reload={offer.reload} />}
    </Loaded>
  );
}

function PricingForms({ offer, market, reload }: { offer: Offer; market: Market; reload: () => Promise<void> }) {
  const tx = useText();
  const [form, setForm] = useState(offer);
  // Package prices follow the saved rate, so the list is refreshed while unsaved edits stay.
  useEffect(() => setForm((old) => ({ ...old, packages: offer.packages })), [offer]);
  const save = useAction();
  const pack = useAction();
  const set = (patch: Partial<Offer>) => setForm((old) => ({ ...old, ...patch }));
  function submit(event: FormEvent) {
    event.preventDefault();
    const { hourlyRate, currency, trialEnabled, trialMinutes, trialPrice, introVideoUrl, subjects } = form;
    void save.run(async () => {
      await apiMutate("/market/offer", "PUT", { hourlyRate, currency, trialEnabled, trialMinutes, trialPrice, introVideoUrl, subjects });
      await reload();
      return tx("تم حفظ الأسعار والتخصصات.", "Prices and subjects saved.");
    });
  }
  function addPack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const values = new FormData(target);
    void pack.run(async () => {
      await apiMutate("/market/packages", "POST", { lessons: Number(values.get("lessons")), minutes: Number(values.get("minutes")), discountPercent: Number(values.get("discount")) });
      target.reset();
      await reload();
      return tx("تمت إضافة الباقة.", "Package added.");
    });
  }
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
      {!market.paymentsEnabled && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-900 xl:col-span-2">
          {tx("الحجز على المنصة مجاني حاليًا. أسعارك هتتحفظ وتظهر للطلاب لما الإدارة تفعّل الدفع.", "Booking is free for now. Your prices are saved and shown to students once the admin turns payments on.")}
        </p>
      )}
      <Panel title={tx("سعر الدرس والدرس التجريبي", "Lesson price and trial lesson")}>
        <form onSubmit={submit}>
          <fieldset disabled={save.busy} className="grid min-w-0 gap-5 font-bold">
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                {tx("سعر الساعة", "Price per hour")}
                <input className={field} type="number" min={0} max={100000} required value={form.hourlyRate} onChange={(e) => set({ hourlyRate: Number(e.target.value) })} />
              </label>
              <label>
                {tx("العملة", "Currency")}
                <select className={field} value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
                  {form.currencies.map((code) => <option key={code}>{code}</option>)}
                </select>
              </label>
            </div>
            <p className="text-sm font-normal text-ink/70">
              {tx("درس 30 دقيقة: ", "30 min lesson: ")}{formatMoney(form.hourlyRate * 50, form.currency)} · {tx("90 دقيقة: ", "90 min: ")}{formatMoney(form.hourlyRate * 150, form.currency)}
            </p>
            <label className="flex items-center gap-3">
              <input type="checkbox" className="h-5 w-5 accent-teal" checked={form.trialEnabled} onChange={(e) => set({ trialEnabled: e.target.checked })} />
              {tx("أقدّم درسًا تجريبيًا (مرة واحدة لكل طالب)", "I offer a trial lesson (once per student)")}
            </label>
            {form.trialEnabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  {tx("مدة الدرس التجريبي", "Trial length")}
                  <select className={field} value={form.trialMinutes} onChange={(e) => set({ trialMinutes: Number(e.target.value) })}>
                    {[30, 60].filter((n) => n <= market.trialMaxMinutes).map((n) => <option key={n} value={n}>{n} {tx("دقيقة", "min")}</option>)}
                  </select>
                </label>
                <label>
                  {tx("سعر الدرس التجريبي (0 = مجاني)", "Trial price (0 = free)")}
                  <input className={field} type="number" min={0} max={100000} required value={form.trialPrice} onChange={(e) => set({ trialPrice: Number(e.target.value) })} />
                </label>
              </div>
            )}
            <fieldset className="min-w-0">
              <legend>{tx("التخصصات", "Subjects")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {market.subjects.map((subject) => {
                  const on = form.subjects.includes(subject.id);
                  return (
                    <button key={subject.id} type="button" aria-pressed={on} disabled={!on && form.subjects.length >= 10}
                      className="rounded-xl border border-ink/15 px-3 py-2 text-sm aria-pressed:border-teal aria-pressed:bg-teal aria-pressed:text-white disabled:opacity-40"
                      onClick={() => set({ subjects: on ? form.subjects.filter((id) => id !== subject.id) : [...form.subjects, subject.id] })}>
                      {tx(subject.nameAr, subject.nameEn)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <label>
              {tx("رابط الفيديو التعريفي (YouTube أو Vimeo)", "Intro video link (YouTube or Vimeo)")}{" "}
              {offer.introVideoUrl && (
                <Badge tone={offer.introVideoStatus === "VERIFIED" ? "good" : offer.introVideoStatus === "REJECTED" ? "bad" : "wait"}>
                  {offer.introVideoStatus === "VERIFIED" ? tx("معتمد", "Approved") : offer.introVideoStatus === "REJECTED" ? tx("مرفوض", "Declined") : tx("قيد المراجعة", "In review")}
                </Badge>
              )}
              <input className={field} dir="ltr" type="url" maxLength={300} value={form.introVideoUrl} onChange={(e) => set({ introVideoUrl: e.target.value })} placeholder="https://youtu.be/…" />
            </label>
            {save.status}
            <button className={primary}>{save.busy ? tx("جارٍ الحفظ…", "Saving…") : tx("حفظ", "Save")}</button>
          </fieldset>
        </form>
      </Panel>
      <Panel title={tx("باقات الخصم", "Discount packages")}>
        {offer.packages.length ? (
          <ul className={rows}>
            {offer.packages.map((row) => (
              <Row key={row.id}>
                <div>
                  <strong>{tx(`${row.lessons} دروس × ${row.minutes} دقيقة`, `${row.lessons} lessons × ${row.minutes} min`)}</strong>
                  <p className="text-sm text-ink/60">{formatMoney(row.priceMinor, offer.currency)} · {tx("خصم", "discount")} {row.discountPercent}%</p>
                </div>
                <button className="grid h-10 w-10 place-items-center rounded-xl text-rose-700 hover:bg-rose-50" disabled={pack.busy} aria-label={tx("حذف الباقة", "Remove package")}
                  onClick={() => pack.run(async () => { await apiMutate("/market/packages/" + row.id, "DELETE"); await reload(); return tx("تم حذف الباقة. الباقات المباعة لا تتأثر.", "Package removed. Packages already sold are not affected."); })}>
                  <Trash2 size={18} />
                </button>
              </Row>
            ))}
          </ul>
        ) : <Empty>{tx("لا توجد باقات بعد.", "No packages yet.")}</Empty>}
        <form onSubmit={addPack} className="mt-5">
          <fieldset disabled={pack.busy} className="grid min-w-0 gap-4 font-bold sm:grid-cols-3">
            <label>{tx("عدد الدروس", "Lessons")}<input className={field} name="lessons" type="number" min={2} max={100} defaultValue={5} required /></label>
            <label>{tx("المدة", "Length")}
              <select className={field} name="minutes" defaultValue={60}>{[30, 60, 90].map((n) => <option key={n} value={n}>{n} {tx("دقيقة", "min")}</option>)}</select>
            </label>
            <label>{tx("الخصم %", "Discount %")}<input className={field} name="discount" type="number" min={0} max={90} defaultValue={10} required /></label>
            <div className="grid gap-3 sm:col-span-3">{pack.status}<button className={primary}>{tx("إضافة باقة", "Add package")}</button></div>
          </fieldset>
        </form>
      </Panel>
    </div>
  );
}

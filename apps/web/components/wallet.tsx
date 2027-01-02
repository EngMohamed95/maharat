"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Landmark, Wallet as WalletIcon } from "lucide-react";
import { apiMutate, formatDateTime, formatMoney } from "../lib/api";
import { useLoad, type Money } from "../lib/platform";
import { Panel, StatCard } from "./dashboard-shell";
import { Badge, Empty, field, Loaded, primary, Row, rows, useAction, type Tone } from "./platform-ui";
import { DataTable, useText } from "./ui";

type WalletData = {
  available: Money[]; pending: Money[]; upcoming: Money[]; escrowHours: number; minPayoutMinor: number;
  account: { holder: string; bank: string; last4: string } | null;
  payouts: { id: string; status: string; amountMinor: number; currency: string; providerReference: string | null; createdAt: string; paidAt: string | null }[];
};
type Plan = { id: string; nameAr: string; nameEn: string; priceMinor: number; currency: string; days: number };
type SubscriptionData = {
  required: boolean; freeDays: number; paymentsEnabled: boolean; plans: Plan[]; paidUntil: string | null;
  current: { status: string; endsAt: string; plan: { nameAr: string; nameEn: string } | null } | null;
};
export const total = (list: Money[]) => (list.length ? list.map((row) => formatMoney(row.amountMinor, row.currency)).join(" + ") : "0");

export function usePayoutLabels(): Record<string, [string, Tone]> {
  const tx = useText();
  return {
    PENDING: [tx("بانتظار الاعتماد", "Awaiting approval"), "wait"], PROCESSING: [tx("جارٍ التحويل", "Transferring"), "wait"],
    PAID: [tx("تم التحويل", "Paid"), "good"], FAILED: [tx("تعذّر التحويل", "Failed"), "bad"], CANCELLED: [tx("ملغي", "Cancelled"), "plain"],
  };
}

export function Wallet() {
  const tx = useText();
  const labels = usePayoutLabels();
  const { data, reload } = useLoad<WalletData>("/wallet");
  const payout = useAction();
  return (
    <div className="grid gap-6">
      <Loaded data={data} reload={reload}>
        {(wallet) => (
          <>
            <div className="kpis">
              <StatCard icon={WalletIcon} label={tx("متاح للسحب", "Available")} value={total(wallet.available)} detail={tx("جاهز لطلب التحويل", "Ready to withdraw")} tone="dark" />
              <StatCard icon={Clock} label={tx("رصيد معلّق", "Pending")} value={total(wallet.pending)} detail={tx(`يُتاح بعد ${wallet.escrowHours} ساعة من إتمام الدرس`, `Released ${wallet.escrowHours} hours after the lesson`)} />
              <StatCard icon={Landmark} label={tx("دروس قادمة مدفوعة", "Upcoming paid lessons")} value={total(wallet.upcoming)} detail={tx("نصيبك بعد إتمام الدروس", "Your share once completed")} />
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
              <Panel title={tx("التحويلات", "Payouts")} action={
                <button className={primary} disabled={payout.busy || !wallet.account || !wallet.available.some((row) => row.amountMinor >= wallet.minPayoutMinor)}
                  onClick={() => payout.run(async () => { await apiMutate("/wallet/payouts", "POST"); await reload(); return tx("تم إرسال طلب السحب للإدارة.", "Withdrawal request sent."); })}>
                  {tx("طلب سحب", "Withdraw")}
                </button>
              }>
                {payout.status}
                <p className="mb-4 text-sm text-ink/60">{tx("الحد الأدنى للسحب: ", "Minimum withdrawal: ")}{(wallet.minPayoutMinor / 100).toLocaleString("en")} {tx("من كل عملة", "per currency")}</p>
                {wallet.payouts.length ? (
                  <DataTable>
                    <thead><tr>{[tx("التاريخ", "Date"), tx("المبلغ", "Amount"), tx("الحالة", "Status"), tx("المرجع", "Reference")].map((name) => <th key={name}>{name}</th>)}</tr></thead>
                    <tbody>
                      {wallet.payouts.map((row) => (
                        <tr key={row.id}>
                          <td>{formatDateTime(row.paidAt ?? row.createdAt)}</td><td><b>{formatMoney(row.amountMinor, row.currency)}</b></td>
                          <td><Badge tone={labels[row.status]?.[1]}>{labels[row.status]?.[0] ?? row.status}</Badge></td><td><bdi>{row.providerReference ?? "—"}</bdi></td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                ) : <Empty>{tx("لا توجد تحويلات بعد.", "No payouts yet.")}</Empty>}
              </Panel>
              <BankAccount account={wallet.account} reload={reload} />
            </div>
          </>
        )}
      </Loaded>
      <SubscriptionPanel />
    </div>
  );
}

function BankAccount({ account, reload }: { account: WalletData["account"]; reload: () => Promise<void> }) {
  const tx = useText();
  const { busy, run, status } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    void run(async () => {
      await apiMutate("/wallet/account", "PUT", { holder: form.get("holder"), bank: form.get("bank"), iban: form.get("iban") });
      (target.elements.namedItem("iban") as HTMLInputElement).value = "";
      await reload();
      return tx("تم حفظ الحساب البنكي.", "Bank account saved.");
    });
  }
  return (
    <Panel title={tx("الحساب البنكي", "Bank account")} hint={account ? "•••• " + account.last4 : undefined}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 font-bold">
          <label>{tx("اسم صاحب الحساب", "Account holder")}<input className={field} name="holder" required minLength={3} maxLength={120} defaultValue={account?.holder} /></label>
          <label>{tx("البنك", "Bank")}<input className={field} name="bank" required minLength={2} maxLength={120} defaultValue={account?.bank} /></label>
          <label>{tx("رقم الآيبان", "IBAN")}<input className={field} name="iban" dir="ltr" required minLength={15} maxLength={50} autoComplete="off" placeholder={account ? "•••• " + account.last4 : "SA…"} /></label>
          <p className="text-sm font-normal text-ink/60">{tx("الآيبان محفوظ مشفّرًا، ولا يظهر كاملًا إلا للإدارة وقت التحويل.", "Your IBAN is stored encrypted and shown in full only to the admin making a transfer.")}</p>
          {status}
          <button className={primary}>{account ? tx("تحديث الحساب", "Update account") : tx("حفظ الحساب", "Save account")}</button>
        </fieldset>
      </form>
    </Panel>
  );
}

function SubscriptionPanel() {
  const tx = useText();
  const router = useRouter();
  const { data, reload } = useLoad<SubscriptionData>("/market/subscription");
  const { busy, run, status } = useAction();
  const [coupon, setCoupon] = useState("");
  return (
    <Panel id="subscription" title={tx("اشتراك المنصة", "Platform subscription")}>
      <Loaded data={data} reload={reload}>
        {(sub) => {
          const daysLeft = sub.paidUntil ? Math.ceil((Date.parse(sub.paidUntil) - Date.now()) / 86400000) : 0;
          return (
            <div className="grid gap-5">
              <div className="rounded-2xl bg-sand p-5">
                {sub.current ? (
                  <p className="font-bold">
                    {sub.current.status === "TRIAL" ? tx("الشهر المجاني", "Free month") : sub.current.plan ? tx(sub.current.plan.nameAr, sub.current.plan.nameEn) : ""} · {tx("ساري حتى ", "valid until ")}{formatDateTime(sub.paidUntil!)}
                  </p>
                ) : <p className="font-bold">{tx("لا يوجد اشتراك ساري.", "No running subscription.")}</p>}
                {sub.current && daysLeft <= 5 && <p className="mt-2 font-bold text-amber-800">{tx(`باقي ${daysLeft} يوم. لا يوجد تجديد تلقائي، جدّد قبل الانتهاء.`, `${daysLeft} day(s) left. There is no automatic renewal, so renew before it ends.`)}</p>}
                <p className="mt-2 text-sm text-ink/60">
                  {sub.required ? tx("الظهور للطلاب والحجز يتطلب اشتراكًا ساريًا.", "You need a running subscription to be listed and booked.") : tx("الاشتراك اختياري حاليًا، وملفك ظاهر للطلاب بدونه.", "Subscribing is optional for now. Your profile is listed without it.")}
                </p>
                {sub.freeDays > 0 && (
                  <button className={primary + " mt-4"} disabled={busy} onClick={() => run(async () => { await apiMutate("/market/subscription/free", "POST"); await reload(); return tx("بدأت فترتك المجانية.", "Your free period has started."); })}>
                    {tx(`ابدأ ${sub.freeDays} يومًا مجانًا`, `Start ${sub.freeDays} days free`)}
                  </button>
                )}
              </div>
              {sub.plans.length > 0 && (
                <>
                  <ul className={rows}>
                    {sub.plans.map((plan) => (
                      <Row key={plan.id}>
                        <div><strong>{tx(plan.nameAr, plan.nameEn)}</strong><p className="text-sm text-ink/60">{formatMoney(plan.priceMinor, plan.currency)} · {plan.days} {tx("يومًا", "days")}</p></div>
                        <button className={primary} disabled={busy || !sub.paymentsEnabled} onClick={() => run(async () => {
                          const { checkoutId } = await apiMutate<{ checkoutId: string }>("/market/subscription/" + plan.id, "POST", coupon.trim() ? { coupon: coupon.trim() } : {});
                          router.push("/pay/" + checkoutId);
                        })}>{sub.current ? tx("تجديد", "Renew") : tx("اشترك", "Subscribe")}</button>
                      </Row>
                    ))}
                  </ul>
                  {sub.paymentsEnabled ? <label className="max-w-xs font-bold">{tx("كود خصم (اختياري)", "Discount code (optional)")}<input className={field} dir="ltr" value={coupon} maxLength={40} onChange={(e) => setCoupon(e.target.value)} /></label>
                    : <p className="text-sm text-ink/60">{tx("الدفع غير مفعّل حاليًا.", "Payments are not available yet.")}</p>}
                </>
              )}
              {status}
            </div>
          );
        }}
      </Loaded>
    </Panel>
  );
}

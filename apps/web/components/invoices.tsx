"use client";
import Link from "next/link";
import { useEffect } from "react";
import { apiMutate, formatDateTime, formatMoney } from "../lib/api";
import { useLoad } from "../lib/platform";
import { useAccount } from "./account";
import { DashboardShell, Panel } from "./dashboard-shell";
import { Badge, Empty, Loaded, primary, quiet, Row, rows, useAction, type Tone } from "./platform-ui";
import { DataTable, useText } from "./ui";

export type Checkout = {
  id: string; number: number; purpose: "BOOKING" | "PACKAGE" | "SUBSCRIPTION"; targetId: string; description: string; status: string;
  listMinor: number; discountMinor: number; amountMinor: number; currency: string; provider: string; expiresAt: string; paidAt: string | null; refundedAt: string | null; createdAt: string;
};
export type OwnedPackage = { id: string; tutorId: string; lessonsTotal: number; lessonsLeft: number; minutes: number; priceMinor: number; currency: string; createdAt: string; tutor: { displayName: string } };

function useLabels() {
  const tx = useText();
  return {
    status: {
      PENDING: [tx("بانتظار الدفع", "Unpaid"), "wait"], PAID: [tx("مدفوعة", "Paid"), "good"], EXPIRED: [tx("منتهية", "Expired"), "plain"],
      REFUND_PENDING: [tx("جارٍ رد المبلغ", "Refund in progress"), "wait"], REFUNDED: [tx("تم رد المبلغ", "Refunded"), "bad"],
    } as Record<string, [string, Tone]>,
    purpose: { BOOKING: tx("درس فردي", "Private lesson"), PACKAGE: tx("باقة دروس", "Lesson package"), SUBSCRIPTION: tx("اشتراك معلّم", "Tutor subscription") },
  };
}

export function Invoices() {
  const tx = useText();
  const labels = useLabels();
  const invoices = useLoad<Checkout[]>("/checkouts");
  const packages = useLoad<OwnedPackage[]>("/market/my-packages");
  return (
    <div className="grid gap-6">
      <Panel title={tx("رصيد الباقات", "Package balance")}>
        <Loaded data={packages.data} reload={packages.reload}>
          {(list) => list.length ? (
            <ul className={rows}>
              {list.map((row) => (
                <Row key={row.id}>
                  <div className="min-w-0 flex-1">
                    <strong><bdi>{row.tutor.displayName}</bdi></strong>
                    <p className="text-sm text-ink/60">{tx(`متبقٍ ${row.lessonsLeft} من ${row.lessonsTotal} · ${row.minutes} دقيقة للدرس`, `${row.lessonsLeft} of ${row.lessonsTotal} left · ${row.minutes} min each`)}</p>
                    <progress className="mt-2 w-full max-w-sm" max={row.lessonsTotal} value={row.lessonsLeft} aria-label={tx("الدروس المتبقية", "Lessons left")} />
                  </div>
                  {row.lessonsLeft > 0 && <Link className={primary} href={"/student/book/" + row.tutorId + "#booking"}>{tx("احجز من الباقة", "Book a lesson")}</Link>}
                </Row>
              ))}
            </ul>
          ) : <Empty>{tx("لا توجد باقات.", "No packages.")}</Empty>}
        </Loaded>
      </Panel>
      <Panel title={tx("سجل المدفوعات", "Payments")}>
        <Loaded data={invoices.data} reload={invoices.reload}>
          {(list) => list.length ? (
            <DataTable>
              <thead><tr>{[tx("الفاتورة", "Invoice"), tx("التاريخ", "Date"), tx("البند", "Item"), tx("المبلغ", "Amount"), tx("الحالة", "Status"), ""].map((name, i) => <th key={i}>{name}</th>)}</tr></thead>
              <tbody>
                {list.map((row) => {
                  const open = row.status === "PENDING" && Date.parse(row.expiresAt) > Date.now();
                  const [label, tone] = labels.status[row.status === "PENDING" && !open ? "EXPIRED" : row.status] ?? [row.status, "plain"];
                  return (
                    <tr key={row.id}>
                      <td><bdi>#{row.number}</bdi></td><td>{formatDateTime(row.paidAt ?? row.createdAt)}</td><td>{labels.purpose[row.purpose]}</td><td><b>{formatMoney(row.amountMinor, row.currency)}</b></td>
                      <td><Badge tone={tone}>{label}</Badge></td><td><Link className={quiet} href={"/pay/" + row.id}>{open ? tx("ادفع", "Pay") : tx("عرض", "View")}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          ) : <Empty>{tx("لا توجد مدفوعات بعد.", "No payments yet.")}</Empty>}
        </Loaded>
      </Panel>
    </div>
  );
}

/** The order before payment and the printable invoice after it. */
export function Pay({ id }: { id: string }) {
  const tx = useText();
  const labels = useLabels();
  const { account } = useAccount();
  const { data, reload } = useLoad<Checkout>("/checkouts/" + id);
  const { busy, run, status } = useAction();
  const waiting = data?.status === "PENDING";
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [waiting, reload]);
  return (
    <DashboardShell role={data?.purpose === "SUBSCRIPTION" ? "tutor" : "student"} title={tx("الفاتورة", "Invoice")} subtitle={tx("تفاصيل الطلب والدفع.", "Order and payment details.")} user={account}>
      <Loaded data={data} reload={reload}>
        {(order) => {
          const open = order.status === "PENDING" && Date.parse(order.expiresAt) > Date.now();
          const [label, tone] = labels.status[order.status === "PENDING" && !open ? "EXPIRED" : order.status] ?? [order.status, "plain"];
          const next = { BOOKING: "/lessons/" + order.targetId + "?confirmed=1", PACKAGE: "/student/invoices", SUBSCRIPTION: "/tutor/wallet" }[order.purpose];
          return (
            <section className="print-area max-w-2xl rounded-3xl bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black">{tx("فاتورة", "Invoice")} <bdi>#{order.number}</bdi></h2><span role="status"><Badge tone={tone}>{label}</Badge></span></div>
              <dl className="my-6 divide-y divide-ink/10">
                {[
                  [tx("البند", "Item"), labels.purpose[order.purpose]], [tx("التاريخ", "Date"), formatDateTime(order.paidAt ?? order.createdAt)],
                  ...(account ? [[tx("باسم", "Billed to"), account.displayName]] : []),
                  [tx("السعر", "Price"), formatMoney(order.listMinor, order.currency)],
                  ...(order.discountMinor ? [[tx("الخصم", "Discount"), "− " + formatMoney(order.discountMinor, order.currency)]] : []),
                  [tx("الإجمالي", "Total"), formatMoney(order.amountMinor, order.currency)],
                ].map(([name, value]) => <div key={name} className="flex flex-wrap justify-between gap-2 py-3"><dt>{name}</dt><dd className="font-bold">{value}</dd></div>)}
              </dl>
              {open && (
                <div className="grid gap-3 print:hidden">
                  <p className="text-sm text-ink/70">{tx("الطلب محجوز حتى ", "Held until ")}{formatDateTime(order.expiresAt)}</p>
                  {order.provider === "SANDBOX" ? (
                    <>
                      <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">{tx("وضع تجريبي على جهاز التطوير: لا يتم خصم أي أموال.", "Development mode: no money is charged.")}</p>
                      <button className={primary} disabled={busy} onClick={() => run(async () => { await apiMutate("/checkouts/" + id + "/sandbox", "POST"); await reload(); })}>{tx("تأكيد دفع تجريبي", "Confirm test payment")}</button>
                    </>
                  ) : (
                    <button className={primary} disabled={busy} onClick={() => run(async () => { location.href = (await apiMutate<{ payUrl: string }>("/checkouts/" + id + "/pay", "POST")).payUrl; })}>{busy ? tx("جارٍ التحويل…", "Redirecting…") : tx("ادفع الآن (مدى، Apple Pay، بطاقة)", "Pay now (mada, Apple Pay, card)")}</button>
                  )}
                </div>
              )}
              {status}
              {!open && order.status !== "PENDING" && (
                <div className="flex flex-wrap gap-3 print:hidden">
                  {order.status === "PAID" && <Link className={primary} href={next}>{order.purpose === "BOOKING" ? tx("تفاصيل الدرس", "Lesson details") : tx("متابعة", "Continue")}</Link>}
                  {order.paidAt && <button className={quiet} onClick={() => window.print()}>{tx("طباعة / حفظ PDF", "Print / save PDF")}</button>}
                </div>
              )}
            </section>
          );
        }}
      </Loaded>
    </DashboardShell>
  );
}

import { Logger } from "@nestjs/common";

export type Order = { id: string; amountMinor: number; currency: string; description: string; expiresAt: Date };
export type PaidState = { paid: boolean; amountMinor: number; currency: string; paymentId: string | null };

export interface PaymentProvider {
  readonly name: string;
  create(order: Order): Promise<{ reference: string; payUrl: string }>;
  state(reference: string): Promise<PaidState>;
  /** Must be safe to call again after a crash or timeout. */
  refund(reference: string, amountMinor: number): Promise<void>;
}

type Invoice = {
  id: string; status: string; amount: number; currency: string; url: string;
  payments?: { id: string; status: string; refunded?: number }[];
};

/**
 * Hosted Moyasar invoice: the card, mada and Apple Pay forms live on Moyasar's page, so no card data reaches us.
 * https://docs.moyasar.com/api/invoices/01-create-invoice
 */
export class MoyasarProvider implements PaymentProvider {
  readonly name = "MOYASAR";
  constructor(private readonly secret: string, private readonly origin: string, private readonly http: typeof fetch = fetch) {}

  private async call<T>(path: string, body?: unknown): Promise<T> {
    const response = await this.http("https://api.moyasar.com/v1" + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization: "Basic " + Buffer.from(this.secret + ":").toString("base64"),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const payload = (await response.json().catch(() => null)) as { type?: string } | null;
    if (!response.ok || !payload) throw new Error(`Moyasar ${response.status} ${payload?.type ?? ""}`.trim());
    return payload as T;
  }

  async create(order: Order) {
    const page = this.origin + "/pay/" + order.id;
    const invoice = await this.call<Invoice>("/invoices", {
      amount: order.amountMinor, currency: order.currency, description: order.description,
      callback_url: this.origin + "/api/payments/webhook",
      success_url: page, back_url: page, expired_at: order.expiresAt.toISOString(),
    });
    return { reference: invoice.id, payUrl: invoice.url };
  }

  private settled(invoice: Invoice) {
    return invoice.payments?.find((payment) => ["paid", "captured", "refunded"].includes(payment.status));
  }

  async state(reference: string) {
    const invoice = await this.call<Invoice>("/invoices/" + encodeURIComponent(reference));
    return {
      paid: invoice.status === "paid", amountMinor: invoice.amount, currency: invoice.currency,
      paymentId: this.settled(invoice)?.id ?? null,
    };
  }

  async refund(reference: string, amountMinor: number) {
    // Refunds have no idempotency key, so look first: a retry after a timeout must not refund twice.
    const payment = this.settled(await this.call<Invoice>("/invoices/" + encodeURIComponent(reference)));
    if (!payment) throw new Error("Moyasar has no settled payment for this invoice");
    if (payment.status === "refunded" || (payment.refunded ?? 0) >= amountMinor) return;
    await this.call("/payments/" + encodeURIComponent(payment.id) + "/refund", { amount: amountMinor });
  }
}

/** Local development only: the /pay page shows a button that marks the order as paid. */
export class SandboxProvider implements PaymentProvider {
  readonly name = "SANDBOX";
  constructor(private readonly origin: string) {}
  async create(order: Order) {
    return { reference: "sandbox_" + order.id, payUrl: this.origin + "/pay/" + order.id };
  }
  async state() {
    return { paid: false, amountMinor: 0, currency: "", paymentId: null };
  }
  async refund() {}
}

export function paymentProvider(env = process.env): PaymentProvider | null {
  const origin = env.WEB_ORIGIN ?? "http://localhost:3000";
  if (env.MOYASAR_SECRET_KEY) return new MoyasarProvider(env.MOYASAR_SECRET_KEY, origin);
  if (env.NODE_ENV === "development" || env.NODE_ENV === "test") return new SandboxProvider(origin);
  new Logger("Payments").log("No payment provider is configured; payments cannot be turned on.");
  return null;
}

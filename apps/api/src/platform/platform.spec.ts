import { minutesPresent } from "./attendance";
import { maskContacts } from "./contact-filter";
import { detectType } from "./files";
import { introVideo, packagePrice } from "./market";
import { MoyasarProvider, paymentProvider } from "./payment-provider";
import { decryptIban, encryptIban, validIban } from "./wallet";

describe("contact filter", () => {
  it.each([
    "رقمي 01012345678", "كلمني ٠١٠ ١٢٣ ٤٥٦ ٧٨", "+966 50 123 4567", "0-1-0-1-2-3-4-5-6-7-8",
    "me@example.com", "name (at) gmail (dot) com", "https://t.me/someone", "wa.me/201012345678", "example.com/me",
    "ضيفني على واتساب", "my telegram please", "@some_handle",
  ])("hides %s", (text) => {
    const result = maskContacts(text);
    expect(result.masked).toBe(true);
    expect(result.text).toContain("•••");
    expect(result.text).not.toMatch(/\d{5}|some_handle|example|someone/);
  });
  it.each([
    "الحصة الساعة 7:30 يوم 2027/01/05", "السعر ٢٠٠ ريال لمدة 60 دقيقة", "Solve exercises 1, 2 and 3 on page 145.",
    "I will meet you @ 5", "نراجع الدرس. ثم نحل التمارين", "3.14 * 2 = 6.28",
  ])("leaves %s alone", (text) => expect(maskContacts(text)).toEqual({ text, masked: false }));
});

it("accepts only embeddable video links", () => {
  const youtube = "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ";
  expect(introVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5")).toBe(youtube);
  expect(introVideo("https://youtu.be/dQw4w9WgXcQ")).toBe(youtube);
  expect(introVideo("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
  for (const bad of ["javascript:alert(1)", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/embed/dQw4w9WgXcQ", "hello"]) expect(introVideo(bad)).toBeNull();
});

it("prices packages so each lesson is a whole amount", () => {
  expect(packagePrice(10000, { lessons: 10, minutes: 60, discountPercent: 10 })).toBe(90000);
  const odd = packagePrice(9999, { lessons: 7, minutes: 30, discountPercent: 13 });
  expect(odd % 7).toBe(0);
  expect(odd).toBeLessThanOrEqual(5000 * 7 * 0.87);
});

it("counts overlapping stays once", () => {
  const at = (minute: number) => new Date(minute * 60000);
  expect(minutesPresent([{ joinedAt: at(20), lastSeenAt: at(30) }, { joinedAt: at(0), lastSeenAt: at(10) }, { joinedAt: at(5), lastSeenAt: at(12) }])).toBe(22);
  expect(minutesPresent([])).toBe(0);
});

it("recognises files by content", () => {
  expect(detectType("a.png", Buffer.from("%PDF-1.7"))).toBe("application/pdf");
  expect(detectType("a.pdf", Buffer.from("<script>"))).toBeNull();
  expect(detectType("a.html", Buffer.from("<html>"))).toBeNull();
  expect(detectType("a.zip", Buffer.from([0x50, 0x4b, 3, 4]))).toBeNull();
});

it("checks and encrypts an IBAN for one tutor only", () => {
  process.env.LESSON_LINK_KEY = "a".repeat(64);
  expect(validIban("SA0380000000608010167519")).toBe(true);
  expect(validIban("SA0380000000608010167518")).toBe(false);
  const stored = encryptIban("SA0380000000608010167519", "tutor-1");
  expect(stored).not.toContain("608010167519");
  expect(decryptIban(stored, "tutor-1")).toBe("SA0380000000608010167519");
  expect(() => decryptIban(stored, "tutor-2")).toThrow();
});

describe("Moyasar", () => {
  const provider = (invoice: object, calls: { url: string; body?: string }[]) =>
    new MoyasarProvider("sk", "https://site.test", (async (url: string, init: { body?: string }) => {
      calls.push({ url, body: init.body });
      return new Response(JSON.stringify(invoice), { status: 200 });
    }) as never);
  it("refunds once", async () => {
    const calls: { url: string; body?: string }[] = [];
    await provider({ id: "i", status: "paid", payments: [{ id: "p", status: "paid", refunded: 0 }] }, calls).refund("i", 500);
    expect(calls.map((call) => call.url)).toEqual(["https://api.moyasar.com/v1/invoices/i", "https://api.moyasar.com/v1/payments/p/refund"]);
    const again: { url: string }[] = [];
    await provider({ id: "i", status: "paid", payments: [{ id: "p", status: "refunded", refunded: 500 }] }, again).refund("i", 500);
    expect(again).toHaveLength(1);
  });
  it("is the only provider allowed in production", () => {
    expect(paymentProvider({ NODE_ENV: "production", WEB_ORIGIN: "https://site.test" } as never)).toBeNull();
  });
});

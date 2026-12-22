import { content, queuedEmail } from "./account-mail";

describe("account notifications", () => {
  it.each([
    ["student", "/student"],
    ["submitted", "/student"],
    ["approved", "/tutor"],
    ["rejected", "/student"],
  ] as const)("creates an Arabic %s email linked to the appropriate dashboard", (event, path) => {
    const msg = content(event, "https://site.example/");
    expect(msg.text).toContain("https://site.example" + path);
    expect(msg.html).toContain('dir="rtl"');
    expect(msg.subject).toMatch(/[\u0600-\u06FF]/);
    expect(queuedEmail(event).metadata).toEqual({event, attempts:0});
  });
  it("distinguishes the receipt from approval", () => {
    expect(content("submitted", "https://site.example").subject)
      .not.toEqual(content("approved", "https://site.example").subject);
  });
});

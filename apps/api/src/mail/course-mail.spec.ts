import { createTransport } from "nodemailer";
import { AccountMail, courseEmail, enrolledContent, type CourseEvent } from "./account-mail";

jest.mock("nodemailer", () => ({ createTransport: jest.fn() }));
const course = { id: "11111111-1111-4111-8111-111111111111", title: "رياضة <b>", tutor: { displayName: "Teacher" }, sessions: [{ startsAt: new Date("2027-01-05T16:00:00Z") }] };
const env = process.env;
beforeEach(() => { process.env = { ...env, SMTP_USER: "info@site.org", SMTP_PASS: "x", WEB_ORIGIN: "https://site.org" }; });
afterEach(() => { process.env = env; });

function setup(found: unknown, event?: CourseEvent) {
  const sendMail = jest.fn().mockResolvedValue({});
  (createTransport as jest.Mock).mockReturnValue({ sendMail, close: jest.fn() });
  const job = { id: "job", createdAt: new Date(), actor: { id: "s", email: "s@mail.org", status: "ACTIVE" }, ...courseEmail("s", course.id, event) };
  const db = {
    auditLog: { findMany: jest.fn().mockResolvedValue([job]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    course: { findFirst: jest.fn().mockResolvedValue(found) },
    studentProfile: { findUnique: jest.fn().mockResolvedValue({ timeZone: "Asia/Dubai" }) },
  };
  return { sendMail, db, mail: new AccountMail(db as never) };
}

describe("course enrolment email", () => {
  it("sends the course link to the enrolled student", async () => {
    const t = setup(course);
    await t.mail["drain"]();
    expect(t.db.course.findFirst.mock.calls[0][0].where.enrollments.some).toEqual({ studentId: "s", status: "ACTIVE" });
    expect(t.sendMail.mock.calls[0][0]).toMatchObject({ to: { address: "s@mail.org" }, text: expect.stringContaining("https://site.org/live/" + course.id) });
    // 16:00 UTC is 8 pm for a student in Dubai.
    expect(t.sendMail.mock.calls[0][0].text).toContain("8:00");
    expect(t.db.auditLog.updateMany.mock.calls.at(-1)[0].data.action).toBe("email.sent");
  });
  it("announces that the tutor started, with the video room link", async () => {
    const t = setup(course, "started");
    await t.mail["drain"]();
    expect(t.db.course.findFirst.mock.calls[0][0].where.status).toBe("STARTED");
    expect(t.sendMail.mock.calls[0][0]).toMatchObject({ subject: expect.stringContaining("بدأ"), text: expect.stringContaining("https://site.org/live/" + course.id) });
  });
  it("skips a student who withdrew before delivery", async () => {
    const t = setup(null);
    await t.mail["drain"]();
    expect(t.sendMail).not.toHaveBeenCalled();
    expect(t.db.auditLog.updateMany.mock.calls.at(-1)[0].data.action).toBe("email.skipped");
  });
  it("escapes tutor-supplied text and shows Cairo time", () => {
    const message = enrolledContent(course, "https://site.org");
    expect(message.html).not.toContain("<b>");
    expect(message.text).toContain("6:00");
  });
  it("refuses sign-up codes in production without a mailbox", async () => {
    delete process.env.SMTP_PASS;
    process.env.NODE_ENV = "production";
    await expect(setup(null).mail.sendCode("a@b.org", "123456")).rejects.toMatchObject({ status: 503 });
  });
});

import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import { createTransport } from "nodemailer";
import { PrismaService } from "../prisma/prisma.service";

const messages = {
  student: ["تم تفعيل حساب الطالب في مهارات", "أهلًا بك في مهارات! تم إنشاء حساب الطالب وتفعيله. يمكنك الآن تصفّح المعلّمين وحجز درسك الأول.", "فتح لوحة الطالب", "/student"],
  submitted: ["استلمنا طلب التدريس في مهارات", "طلبك الآن قيد المراجعة. سنرسل لك قرار الإدارة على هذا البريد. يمكنك استخدام حساب الطالب في أثناء المراجعة.", "فتح حسابي", "/student"],
  approved: ["تم قبول طلب التدريس في مهارات", "مبروك! اعتمدت الإدارة طلب التدريس. يمكنك الآن فتح لوحة المعلّم وإدارة كورساتك ومواعيدك.", "فتح لوحة المعلّم", "/tutor"],
  rejected: ["نتيجة طلب التدريس في مهارات", "انتهت مراجعة طلبك ولم تتم الموافقة عليه. يظل حساب الطالب متاحًا لك.", "فتح حسابي", "/student"],
} as const;

type Event = keyof typeof messages;
export function queuedEmail(event: Event) {
  return { resourceType: "AccountEmail", action: "email.pending", metadata: { event, attempts: 0 } };
}

export type CourseEvent = "enrolled" | "started";
export function courseEmail(studentId: string, courseId: string, event: CourseEvent = "enrolled") {
  return { actorId: studentId, resourceId: courseId, resourceType: "CourseEmail", action: "email.pending", metadata: { event, attempts: 0 } };
}

const escape = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function render(subject: string, body: string, inner: string) {
  return `<div lang="ar" dir="rtl" style="font:17px/1.9 Arial,sans-serif;color:#132f48;max-width:540px;margin:auto;padding:28px">
      <strong style="color:#087d85">مهارات</strong><h2>${escape(subject)}</h2><p>${escape(body)}</p>
      ${inner}</div>`;
}
const button = (label: string, link: string) =>
  `<a style="display:inline-block;background:#087d85;color:white;padding:8px 22px;border-radius:10px;text-decoration:none" href="${escape(link)}">${escape(label)}</a>`;

export function content(event: Event, origin: string) {
  const [subject, body, label, path] = messages[event];
  const link = new URL(path, origin).href;
  return { subject, text: body + "\n\n" + label + "\n" + link, html: render(subject, body, button(label, link)) };
}

export function codeContent(code: string) {
  const subject = "كود تأكيد التسجيل في مهارات";
  const body = "اكتب الكود ده في صفحة التسجيل لتأكيد بريدك. الكود صالح لمدة 10 دقائق. لو ما طلبتش التسجيل، تجاهل الرسالة.";
  return { subject, text: body + "\n\n" + code, html: render(subject, body, `<p dir="ltr" style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center">${code}</p>`) };
}

const when = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
});
type EnrolledCourse = { id: string; title: string; tutor: { displayName: string }; sessions: { startsAt: Date }[] };
export function enrolledContent(course: EnrolledCourse, origin: string) {
  const subject = "تم تسجيلك في كورس " + course.title.replace(/\s+/g, " ");
  const body = "ده لينك دخول الكورس. افتحه في ميعاد الحصة بعد ما المدرّس يبدأ الكورس، وسجّل الدخول بنفس الحساب اللي سجّلت بيه.";
  const link = new URL("/live/" + encodeURIComponent(course.id), origin).href;
  const details = ["المدرّس: " + course.tutor.displayName, "المواعيد بتوقيت القاهرة:", ...course.sessions.map((s) => when.format(s.startsAt))];
  return {
    subject,
    text: [body, ...details, "", "دخول الكورس", link].join("\n"),
    html: render(subject, body, `<p>${details.map(escape).join("<br>")}</p>` + button("دخول الكورس", link)),
  };
}

export function startedContent(course: EnrolledCourse, origin: string) {
  const subject = "المدرّس بدأ كورس " + course.title.replace(/\s+/g, " ");
  const body = "المدرّس " + course.tutor.displayName + " بدأ الكورس. ادخل دلوقتي على فصل الفيديو والشات مع باقي المجموعة، وسجّل الدخول بنفس الحساب اللي سجّلت بيه.";
  const link = new URL("/live/" + encodeURIComponent(course.id), origin).href;
  return { subject, text: [body, "", "دخول فصل الفيديو", link].join("\n"), html: render(subject, body, button("دخول فصل الفيديو", link)) };
}

@Injectable()
export class AccountMail implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(AccountMail.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly sender = process.env.SMTP_USER?.trim();
  private readonly transport = this.sender && process.env.SMTP_PASS ? createTransport({
    host: "smtp.hostinger.com", port: 465, secure: true,
    auth: { user: this.sender, pass: process.env.SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  }) : undefined;

  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    if (!this.transport) {
      this.log.warn("Account email queued until SMTP_USER and SMTP_PASS are configured");
      return;
    }
    this.timer = setInterval(() => this.wake(), 30000);
    this.timer.unref();
    this.wake();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
    this.transport?.close();
  }

  wake() {
    if (!this.transport || this.running) return;
    this.running = true;
    void this.drain().catch(() => this.log.error("Account email queue unavailable"))
      .finally(() => { this.running = false; });
  }

  /** Sent directly rather than queued: the visitor is waiting, and the plain code must never be stored. */
  async sendCode(email: string, code: string) {
    if (!this.transport) {
      if (process.env.NODE_ENV === "production") {
        this.log.error("Sign-up is blocked until SMTP_USER and SMTP_PASS are configured");
        throw new ServiceUnavailableException("Verification email is unavailable");
      }
      this.log.warn("Development sign-up code for " + email + ": " + code);
      return;
    }
    try {
      await this.transport.sendMail({
        from: { name: "مهارات", address: this.sender! }, to: { name: "", address: email }, ...codeContent(code),
      });
    } catch {
      this.log.warn("Sign-up code delivery failed");
      throw new ServiceUnavailableException("Verification email could not be sent");
    }
  }

  // Null once the seat or course is no longer active, so a delayed message is dropped.
  private async courseMessage(event: CourseEvent, courseId: string | null, studentId?: string) {
    if (!courseId || !studentId) return null;
    const course = await this.db.course.findFirst({
      where: { id: courseId, status: event === "started" ? "STARTED" : { in: ["OPEN", "STARTED"] }, enrollments: { some: { studentId, status: "ACTIVE" } } },
      select: { id: true, title: true, tutor: { select: { displayName: true } }, sessions: { orderBy: { startsAt: "asc" }, select: { startsAt: true } } },
    });
    return course && (event === "started" ? startedContent : enrolledContent)(course, process.env.WEB_ORIGIN!);
  }

  // Each delivery has its own log record created in the same transaction as the account event.
  // The timestamp in the claim allows another instance to recover after a worker exits.
  private async drain() {
    const now = Date.now();
    const jobs = await this.db.auditLog.findMany({
      where: { resourceType: { in: ["AccountEmail", "CourseEmail"] }, OR: [
        { action: "email.pending" },
        { action: { startsWith: "email.wait.", lte: "email.wait." + now } },
      ] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 25,
      select: { id:true, action:true, resourceType:true, resourceId:true, metadata:true, createdAt:true, actor:{ select:{ id:true, email:true, status:true } } },
    });
    for (const job of jobs) {
      const { event, attempts } = job.metadata as {event:Event | CourseEvent; attempts:number};
      const claim = "email.wait." + (Date.now() + 180000);
      const claimed = await this.db.auditLog.updateMany({
        where:{id:job.id,action:job.action}, data:{action:claim},
      });
      if (!claimed.count) continue;
      const recipient = job.actor?.email;
      let action = "email.skipped";
      // Never send a delayed "pending" notice after the review has already finished.
      const message = job.resourceType === "CourseEmail" ? await this.courseMessage(event as CourseEvent, job.resourceId, job.actor?.id) : content(event as Event, process.env.WEB_ORIGIN!);
      const current = event !== "submitted" || (job.actor && await this.db.tutorApplication.count({
        where: { applicantId: job.actor.id, status: "SUBMITTED" },
      }));
      if (message && current && recipient && job.actor?.status === "ACTIVE" && !/\.local$/i.test(recipient) &&
          !/@example\.(com|org|net)$/i.test(recipient) && Date.now()-job.createdAt.getTime()<86400000) {
        try {
          await this.transport!.sendMail({
            from: {name:"مهارات",address:this.sender!}, to:{name:"",address:recipient},
            messageId: "<"+job.id+"@"+this.sender!.split("@").pop()+">",
            ...message,
          });
          action = "email.sent";
        } catch {
          const delay = [60000,300000,1800000,7200000][attempts];
          action = delay ? "email.wait." + (Date.now()+delay) : "email.failed";
          this.log.warn("Account email delivery failed for " + event + " attempt " + (attempts+1));
        }
      }
      await this.db.auditLog.updateMany({where:{id:job.id,action:claim},data:{
        action, metadata:{event,attempts:attempts+1},
      }});
    }
  }
}

@Global()
@Module({ providers: [AccountMail], exports: [AccountMail] })
export class AccountMailModule {}

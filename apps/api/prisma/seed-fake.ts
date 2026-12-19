// DEVELOPMENT-ONLY fake data: approved tutors with their courses, students, and a booking history (completed lessons with
// reviews, upcoming confirmed lessons, cancellations with mock refunds). Every fake account uses an
// @fake.maharat.local email and the password Demo123!. Re-running removes the previous fake data first,
// so the result is always the same set. Run the base seed (prisma/seed.ts) before this one.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "argon2";
import {
  BookingStatus,
  BookingType,
  CourseKind,
  CourseStatus,
  EnrollmentStatus,
  LessonStatus,
  PaymentEventType,
  PaymentStatus,
  PrismaClient,
  RefundStatus,
  RoleName,
  TutorProfileStatus,
} from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const FAKE_DOMAIN = "@fake.maharat.local";
const COMMISSION_BASIS_POINTS = 1500;
const TIME_ZONE = "Africa/Cairo";

// Deterministic PRNG so every run produces the same data.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(20261215);
const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));

type FakeTutor = {
  key: string;
  displayName: string;
  headline: string;
  biography: string;
  hourlyRateMinor: number;
  languages: { code: string; proficiency: number; isNative: boolean }[];
};
type FakeCourse = { title: string; description: string };

// Courses per tutor key. A tutor can teach several courses; each booking belongs to one of them.
const courses: Record<string, FakeCourse[]> = {
  "ahmed.hassan": [{ title: "إنجليزي الأعمال والاجتماعات", description: "مصطلحات الاجتماعات والإيميلات والعروض التقديمية بمواقف عمل حقيقية." }, { title: "محادثة إنجليزية للمستوى المتوسط", description: "جلسات محادثة حرة مع تصحيح الأخطاء الشائعة وتوسيع المفردات." }],
  "mona.ibrahim": [{ title: "العربية للمبتدئين", description: "الحروف والقراءة والجمل اليومية الأساسية خطوة بخطوة." }, { title: "العامية المصرية", description: "تكلم مثل المصريين: تحيات، تسوّق، مواصلات، وحوارات يومية." }],
  "karim.mostafa": [{ title: "تحضير IELTS Academic", description: "خطة 8 أسابيع تغطي المهارات الأربع مع امتحانات تجريبية وتصحيح Writing." }, { title: "تحضير TOEFL iBT", description: "استراتيجيات كل قسم وتدريب على أسئلة حقيقية بتوقيت الامتحان." }, { title: "Speaking Band 7+", description: "تدريب مكثف على Speaking Part 1-3 مع تقييم بعد كل جلسة." }],
  "laila.saeed": [{ title: "فرنسي A1 من الصفر", description: "أساسيات النطق والقواعد والمحادثة للمبتدئين تمامًا." }, { title: "تحضير DELF B1/B2", description: "تدريب على أقسام الامتحان مع نماذج سابقة وتصحيح مفصل." }],
  "omar.farouk": [{ title: "ألماني A1-A2 للسفر", description: "الألمانية الأساسية للدراسة والعمل في ألمانيا." }, { title: "تحضير Goethe B1", description: "تدريب شامل على امتحان Goethe-Zertifikat B1." }],
  "rana.khalil": [{ title: "إنجليزي للأطفال 6-10 سنوات", description: "قصص وألعاب وأغاني لتعليم الأطفال الإنجليزية بمتعة." }, { title: "إنجليزي للمراهقين", description: "قواعد ومحادثة ومساعدة في مناهج المدرسة للمرحلة الإعدادية والثانوية." }],
  "sofia.martinez": [{ title: "Spanish for Travelers", description: "Essential phrases for airports, hotels, restaurants and getting around." }, { title: "Conversational Spanish B1", description: "Relaxed conversation practice on everyday topics and culture." }],
  "james.walker": [{ title: "Business English Masterclass", description: "Negotiations, presentations and professional emails for managers." }, { title: "Job Interview Preparation", description: "Mock interviews with detailed feedback on answers and delivery." }],
  "claire.dubois": [{ title: "French Conversation Club", description: "Speak French from day one with topics you choose." }, { title: "French Grammar Made Simple", description: "Clear explanations of tenses and structures with practice." }],
  "hana.youssef": [{ title: "النحو العربي للثانوية", description: "شرح مبسّط للنحو والإعراب لطلاب الثانوية العامة." }, { title: "التعبير والكتابة الإبداعية", description: "تطوير مهارات الكتابة والتعبير بالعربية الفصحى." }],
  "markus.weber": [{ title: "German A1 Intensive", description: "A fast-paced start with grammar, vocabulary and speaking." }, { title: "German B2 Conversation", description: "Discussions on current topics to reach fluent, natural German." }],
  "tarek.nabil": [{ title: "إسباني للمبتدئين بالعربي", description: "أساسيات الإسبانية مشروحة بالعربي من أول درس." }, { title: "إسباني محادثة يومية", description: "مواقف حياتية وحوارات قصيرة لبناء الثقة في الكلام." }],
};
// Courses for the existing demo tutor (tutor@maharat.local). They are replaced on every run, matched by title.
const demoTutorCourses: FakeCourse[] = [
  { title: "محادثة إنجليزية بثقة", description: "جلسات محادثة عملية لتتكلم الإنجليزية بطلاقة وبدون خوف من الأخطاء." },
  { title: "تحضير IELTS خلال 6 أسابيع", description: "خطة مركزة للمهارات الأربع مع اختبارات تجريبية أسبوعية." },
  { title: "إنجليزي للمقابلات الشخصية", description: "تحضير لأسئلة المقابلات الشائعة مع تدريب على الإجابات." },
];

// Group courses: a tutor-set number of seats, price and session list. Sessions fall on Friday/Saturday, outside the
// Sunday–Thursday availability used by the bookings below, and each course has its own hour so a student never clashes.
type FakeGroup = { tutor: string; title: string; description: string; capacity: number; priceMinor: number; sessions: number; minutes: number; firstDay: number; seats: number; withdrawn?: number; demoStudent?: boolean };
const groupCourses: FakeGroup[] = [
  { tutor: "ahmed.hassan", title: "محادثة إنجليزية جماعية – مستوى متوسط", description: "مجموعة صغيرة نتكلم فيها عن مواضيع الحياة والشغل، مع تصحيح فوري للنطق والأخطاء الشائعة.", capacity: 6, priceMinor: 6000, sessions: 6, minutes: 60, firstDay: 5, seats: 3, demoStudent: true },
  { tutor: "mona.ibrahim", title: "العامية المصرية في 4 أسابيع", description: "للأجانب اللي عايزين يتكلموا مصري في الشارع والشغل: تحيات، مواصلات، أكل، ومشاوير يومية.", capacity: 5, priceMinor: 4500, sessions: 8, minutes: 60, firstDay: 8, seats: 2, withdrawn: 1 },
  { tutor: "karim.mostafa", title: "معسكر IELTS Writing", description: "أربع ورش مكثفة على Task 1 وTask 2 مع تصحيح مقالة لكل طالب في كل ورشة.", capacity: 4, priceMinor: 9000, sessions: 4, minutes: 90, firstDay: 4, seats: 4 },
  { tutor: "laila.saeed", title: "Français A1 en groupe", description: "بداية الفرنسية من الصفر مع مجموعة: الحروف والنطق والجمل الأساسية للتعارف والسفر.", capacity: 8, priceMinor: 5500, sessions: 6, minutes: 60, firstDay: 11, seats: 5 },
  { tutor: "rana.khalil", title: "نادي القصص الإنجليزية للأطفال", description: "قصص وألعاب جماعية للأطفال من 7 إلى 11 سنة لبناء المفردات والثقة في الكلام.", capacity: 6, priceMinor: 3500, sessions: 4, minutes: 45, firstDay: 3, seats: 1 },
  { tutor: "demo", title: "English Grammar Bootcamp – جماعي", description: "خمس حصص تراجع فيها أهم قواعد الإنجليزي بتمارين جماعية وواجب قصير بعد كل حصة.", capacity: 5, priceMinor: 5000, sessions: 5, minutes: 60, firstDay: 6, seats: 2, demoStudent: true },
];

const tutors: FakeTutor[] = [
  { key: "ahmed.hassan", displayName: "أحمد حسن", headline: "مدرّس لغة إنجليزية للمحادثة والأعمال", biography: "خبرة ثماني سنوات في تدريس الإنجليزية للكبار، مع تركيز على الطلاقة في الاجتماعات والعروض التقديمية.", hourlyRateMinor: 2000, languages: [{ code: "en", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
  { key: "mona.ibrahim", displayName: "منى إبراهيم", headline: "معلّمة لغة عربية لغير الناطقين بها", biography: "أدرّس الفصحى والعامية المصرية بأسلوب تواصلي، من المستوى المبتدئ حتى المتقدم.", hourlyRateMinor: 1500, languages: [{ code: "ar", proficiency: 5, isNative: true }, { code: "en", proficiency: 4, isNative: false }] },
  { key: "karim.mostafa", displayName: "كريم مصطفى", headline: "تحضير IELTS وTOEFL بخطة مضمونة", biography: "ساعدت أكثر من 300 طالب على تحقيق الدرجة المطلوبة في IELTS عبر تدريبات وامتحانات تجريبية أسبوعية.", hourlyRateMinor: 2800, languages: [{ code: "en", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
  { key: "laila.saeed", displayName: "ليلى سعيد", headline: "لغة فرنسية من الصفر حتى DELF B2", biography: "درست في ليون وأدرّس الفرنسية منذ ست سنوات، مع اهتمام خاص بالنطق والقواعد.", hourlyRateMinor: 2200, languages: [{ code: "fr", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
  { key: "omar.farouk", displayName: "عمر فاروق", headline: "ألماني للدراسة والعمل في ألمانيا", biography: "أحضّر الطلاب لامتحانات Goethe وTestDaF، وأشرح الحياة اليومية والعمل في ألمانيا من تجربة شخصية.", hourlyRateMinor: 2500, languages: [{ code: "de", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
  { key: "rana.khalil", displayName: "رنا خليل", headline: "إنجليزي للأطفال والمراهقين بطريقة ممتعة", biography: "دروس تفاعلية بالألعاب والقصص تجعل الطفل يحب اللغة ويتكلمها بثقة.", hourlyRateMinor: 1200, languages: [{ code: "en", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
  { key: "sofia.martinez", displayName: "Sofía Martínez", headline: "Conversational Spanish with a native speaker", biography: "Native speaker from Madrid. Relaxed, conversation-first lessons built around your interests and travel plans.", hourlyRateMinor: 1900, languages: [{ code: "es", proficiency: 5, isNative: true }, { code: "en", proficiency: 4, isNative: false }] },
  { key: "james.walker", displayName: "James Walker", headline: "Native English tutor for professionals", biography: "Former corporate trainer from London. I focus on emails, negotiations and interview practice.", hourlyRateMinor: 3200, languages: [{ code: "en", proficiency: 5, isNative: true }] },
  { key: "claire.dubois", displayName: "Claire Dubois", headline: "Professeure de français native, tous niveaux", biography: "Native French tutor from Paris. Grammar made simple and lots of real conversation practice.", hourlyRateMinor: 2600, languages: [{ code: "fr", proficiency: 5, isNative: true }, { code: "en", proficiency: 4, isNative: false }] },
  { key: "hana.youssef", displayName: "هناء يوسف", headline: "تجويد العربية وقواعد النحو للطلاب", biography: "معلّمة لغة عربية لطلاب المدارس والجامعات، أبسّط النحو والإعراب بأمثلة واضحة.", hourlyRateMinor: 1300, languages: [{ code: "ar", proficiency: 5, isNative: true }] },
  { key: "markus.weber", displayName: "Markus Weber", headline: "German grammar and conversation, A1 to C1", biography: "Native speaker from Berlin with a teaching certificate. Structured lessons with homework and progress tracking.", hourlyRateMinor: 3000, languages: [{ code: "de", proficiency: 5, isNative: true }, { code: "en", proficiency: 5, isNative: false }] },
  { key: "tarek.nabil", displayName: "طارق نبيل", headline: "إسباني للمبتدئين بالعربي", biography: "أشرح الإسبانية بالعربية خطوة بخطوة للمبتدئين، مع تمارين نطق ومحادثة من أول درس.", hourlyRateMinor: 1600, languages: [{ code: "es", proficiency: 5, isNative: false }, { code: "ar", proficiency: 5, isNative: true }] },
];

const studentNames = [
  "ياسمين عادل", "محمد السيد", "فاطمة الزهراء", "خالد عبد الله", "مريم حسين", "أحمد رضا", "نور الهدى", "زياد طارق",
  "سلمى منير", "علي حمدي", "دينا فؤاد", "مصطفى كمال", "هدى سامي", "يوسف أشرف", "آية محمود", "إبراهيم نصر",
  "ريم وليد", "حسام الدين", "شهد ماجد", "عبد الرحمن جمال", "Emily Johnson", "Lucas Brown", "Amira Haddad", "Noah Wilson",
  "Lina Chen", "Adam Rossi", "Sara Lindqvist", "Hugo Martin", "Maya Patel", "Ethan Clark",
];
const studentTimeZones = ["Africa/Cairo", "Asia/Riyadh", "Asia/Dubai", "Europe/London", "Europe/Berlin", "America/New_York"];
const studentBios = [
  "أريد تحسين المحادثة للعمل.", "أستعد لامتحان دولي هذا العام.", "أتعلم اللغة للسفر والدراسة.", "مبتدئ وأحب التعلم خطوة بخطوة.",
  "Learning for a new job abroad.", "I want to talk with my family in their language.", null,
];
const reviewComments = [
  "مدرّس ممتاز وشرحه واضح جداً.", "استفدت كثيراً من الدرس، شكراً!", "صبور ومنظم، أنصح به بشدة.", "الدرس كان ممتعاً ومفيداً.",
  "Great lesson, very patient and clear.", "Really helpful feedback on my speaking.", "Well prepared and friendly.", null,
];

// Booked slots per user, to respect the no-overlap rule for active bookings.
const busy = new Map<string, { start: number; end: number }[]>();
const isFree = (userId: string, start: Date, end: Date) =>
  !(busy.get(userId) ?? []).some((slot) => start.getTime() < slot.end && slot.start < end.getTime());
const reserve = (userId: string, start: Date, end: Date) => {
  const slots = busy.get(userId) ?? [];
  slots.push({ start: start.getTime(), end: end.getTime() });
  busy.set(userId, slots);
};

// A whole-hour slot between 16:00 and 21:00 Cairo time (UTC+2) on the given day offset from today.
function slotOn(dayOffset: number, durationMinutes: number) {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + dayOffset);
  start.setUTCHours(between(14, 19), 0, 0, 0);
  return { start, end: new Date(start.getTime() + durationMinutes * 60_000) };
}

async function removePreviousFakeData() {
  const fakeUsers = await prisma.user.findMany({ where: { email: { endsWith: FAKE_DOMAIN } }, select: { id: true } });
  const ids = fakeUsers.map((user) => user.id);
  // Fake bookings between two demo accounts have no fake user, so they are found by their "fake-" payment key.
  const bookingWhere = {
    OR: [{ studentId: { in: ids } }, { tutorId: { in: ids } }, { payments: { some: { idempotencyKey: { startsWith: "fake-" } } } }],
  };
  const bookingIds = (await prisma.booking.findMany({ where: bookingWhere, select: { id: true } })).map((row) => row.id);
  const paymentIds = (await prisma.payment.findMany({ where: { bookingId: { in: bookingIds } }, select: { id: true } })).map((row) => row.id);
  // Seats in fake group courses (also seats real accounts took in them while trying the site) go before their courses.
  const groupTitles = groupCourses.filter((group) => group.tutor === "demo").map((group) => group.title);
  await prisma.$transaction([
    prisma.courseEnrollment.deleteMany({
      where: { OR: [{ paymentReference: { startsWith: "fake-" } }, { studentId: { in: ids } }, { course: { tutorId: { in: ids } } }, { course: { tutor: { email: "tutor@maharat.local" }, title: { in: groupTitles } } }] },
    }),
    prisma.review.deleteMany({ where: { bookingId: { in: bookingIds } } }),
    prisma.payoutItem.deleteMany({ where: { bookingId: { in: bookingIds } } }),
    prisma.ledgerEntry.deleteMany({ where: { OR: [{ bookingId: { in: bookingIds } }, { paymentId: { in: paymentIds } }] } }),
    prisma.paymentEvent.deleteMany({ where: { paymentId: { in: paymentIds } } }),
    prisma.refund.deleteMany({ where: { paymentId: { in: paymentIds } } }),
    prisma.payment.deleteMany({ where: { id: { in: paymentIds } } }),
    prisma.lessonSession.deleteMany({ where: { bookingId: { in: bookingIds } } }),
    prisma.booking.deleteMany({ where: { id: { in: bookingIds } } }),
    prisma.payout.deleteMany({ where: { tutorId: { in: ids } } }),
    prisma.tutorApplication.deleteMany({ where: { applicantId: { in: ids } } }),
    prisma.course.deleteMany({ where: { tutor: { email: "tutor@maharat.local" }, title: { in: [...demoTutorCourses.map((course) => course.title), ...groupTitles] } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  if (ids.length || bookingIds.length) console.info(`Removed ${ids.length} previous fake users and ${bookingIds.length} fake bookings.`);
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Fake data must never be seeded in production.");

  await removePreviousFakeData();

  const roles = Object.fromEntries((await prisma.role.findMany()).map((role) => [role.name, role.id])) as Record<RoleName, string>;
  if (!roles.STUDENT || !roles.TUTOR) throw new Error("Roles are missing: run the base seed (npm run db:seed) first.");
  const languageIds = Object.fromEntries((await prisma.language.findMany()).map((row) => [row.code, row.id]));
  const passwordHash = await hash("Demo123!", { type: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  // Tutors: approved, with languages and weekly availability (Sunday–Thursday, 16:00–22:00 Cairo time).
  const tutorRows: { userId: string; profileId: string; hourlyRateMinor: number; courseIds: string[] }[] = [];
  for (const tutor of tutors) {
    const user = await prisma.user.create({
      data: {
        email: `${tutor.key}${FAKE_DOMAIN}`,
        displayName: tutor.displayName,
        passwordHash,
        emailVerifiedAt: new Date(),
        roles: { create: [{ roleId: roles.TUTOR }] },
        tutorProfile: {
          create: {
            slug: tutor.key.replace(".", "-"),
            headline: tutor.headline,
            biography: tutor.biography,
            timeZone: TIME_ZONE,
            hourlyRateMinor: tutor.hourlyRateMinor,
            currency: "USD",
            status: TutorProfileStatus.APPROVED,
            approvedAt: new Date(Date.now() - between(30, 300) * 86_400_000),
            languages: { create: tutor.languages.map((language) => ({ languageId: languageIds[language.code], proficiency: language.proficiency, isNative: language.isNative })) },
            availabilityRules: {
              create: [0, 1, 2, 3, 4].map((dayOfWeek) => ({ dayOfWeek, startMinute: 960, endMinute: 1320, timeZone: TIME_ZONE, effectiveFrom: new Date("2026-01-01") })),
            },
          },
        },
        courses: { create: (courses[tutor.key] ?? []).map((course, index) => ({ ...course, createdAt: new Date(Date.now() - (60 - index) * 86_400_000) })) },
      },
      include: { tutorProfile: true, courses: { orderBy: { createdAt: "asc" } } },
    });
    tutorRows.push({ userId: user.id, profileId: user.tutorProfile!.id, hourlyRateMinor: tutor.hourlyRateMinor, courseIds: user.courses.map((course) => course.id) });
  }

  // Students.
  const studentIds: string[] = [];
  for (const [index, displayName] of studentNames.entries()) {
    const user = await prisma.user.create({
      data: {
        email: `student${String(index + 1).padStart(2, "0")}${FAKE_DOMAIN}`,
        displayName,
        passwordHash,
        emailVerifiedAt: new Date(),
        createdAt: new Date(Date.now() - between(5, 200) * 86_400_000),
        roles: { create: [{ roleId: roles.STUDENT }] },
        studentProfile: { create: { timeZone: pick(studentTimeZones), nativeLanguage: index < 20 ? "ar" : "en", bio: pick(studentBios) } },
      },
    });
    studentIds.push(user.id);
  }

  // The existing demo accounts also get lessons with the fake users, so their dashboards have data.
  const demoStudents = await prisma.user.findMany({ where: { email: { in: ["student@maharat.local", "student2@maharat.local"] } }, select: { id: true } });
  const demoTutor = await prisma.user.findUnique({ where: { email: "tutor@maharat.local" }, include: { tutorProfile: true } });
  const demoUserIds = [...demoStudents.map((row) => row.id), ...(demoTutor ? [demoTutor.id] : [])];
  for (const booking of await prisma.booking.findMany({ where: { OR: [{ studentId: { in: demoUserIds } }, { tutorId: { in: demoUserIds } }] } })) {
    reserve(booking.studentId, booking.startsAt, booking.endsAt);
    reserve(booking.tutorId, booking.startsAt, booking.endsAt);
  }
  const allTutors = [...tutorRows];
  if (demoTutor?.tutorProfile) {
    const demoCourseIds: string[] = [];
    for (const [index, course] of demoTutorCourses.entries()) {
      const row = await prisma.course.create({ data: { ...course, tutorId: demoTutor.id, createdAt: new Date(Date.now() - (60 - index) * 86_400_000) } });
      demoCourseIds.push(row.id);
    }
    allTutors.push({ userId: demoTutor.id, profileId: demoTutor.tutorProfile.id, hourlyRateMinor: demoTutor.tutorProfile.hourlyRateMinor, courseIds: demoCourseIds });
  }

  const plans: { studentId: string; past: number; upcoming: number; cancelled: number }[] = [
    ...studentIds.map((studentId) => ({ studentId, past: between(1, 5), upcoming: between(0, 2), cancelled: random() < 0.3 ? 1 : 0 })),
    ...demoStudents.map((row) => ({ studentId: row.id, past: 4, upcoming: 3, cancelled: 1 })),
  ];

  const counts = { completed: 0, confirmed: 0, cancelled: 0, reviews: 0, inCourse: 0 };
  for (const plan of plans) {
    // Each student sticks mostly with one or two tutors, like real learners do. Demo students always include the demo tutor.
    const favourite = demoStudents.some((row) => row.id === plan.studentId) && demoTutor ? allTutors[allTutors.length - 1] : pick(allTutors);
    // ...and with one course of that tutor; about 10% of lessons stay single lessons outside any course.
    const favouriteCourse = favourite.courseIds.length ? pick(favourite.courseIds) : null;
    const kinds = [
      ...Array<"past">(plan.past).fill("past"),
      ...Array<"upcoming">(plan.upcoming).fill("upcoming"),
      ...Array<"cancelled">(plan.cancelled).fill("cancelled"),
    ];
    for (const [index, kind] of kinds.entries()) {
      const tutor = random() < 0.7 ? favourite : pick(allTutors);
      const courseId = !tutor.courseIds.length || random() < 0.1 ? null : tutor === favourite ? favouriteCourse : pick(tutor.courseIds);
      if (courseId) counts.inCourse += 1;
      const durationMinutes = pick([30, 60, 60, 60, 90]);
      let slot: { start: Date; end: Date } | undefined;
      for (let attempt = 0; attempt < 40 && !slot; attempt += 1) {
        const dayOffset = kind === "past" ? -between(1, 60) : between(1, 21);
        const candidate = slotOn(dayOffset, durationMinutes);
        if (isFree(plan.studentId, candidate.start, candidate.end) && isFree(tutor.userId, candidate.start, candidate.end)) slot = candidate;
      }
      if (!slot) continue;
      reserve(plan.studentId, slot.start, slot.end);
      reserve(tutor.userId, slot.start, slot.end);

      const priceMinor = Math.round((tutor.hourlyRateMinor * durationMinutes) / 60);
      const platformFeeMinor = Math.round((priceMinor * COMMISSION_BASIS_POINTS) / 10_000);
      const bookedAt = new Date(Math.min(slot.start.getTime() - between(1, 10) * 86_400_000, Date.now() - 3_600_000));
      const status = kind === "past" ? BookingStatus.COMPLETED : kind === "upcoming" ? BookingStatus.CONFIRMED : BookingStatus.CANCELLED;
      const cancelledAt = kind === "cancelled" ? new Date(Math.min(bookedAt.getTime() + 86_400_000, Date.now())) : null;

      const booking = await prisma.booking.create({
        data: {
          studentId: plan.studentId,
          tutorId: tutor.userId,
          courseId,
          type: index === 0 ? BookingType.TRIAL : BookingType.REGULAR,
          status,
          startsAt: slot.start,
          endsAt: slot.end,
          timeZone: TIME_ZONE,
          priceMinor,
          currency: "USD",
          commissionBasisPoints: COMMISSION_BASIS_POINTS,
          platformFeeMinor,
          tutorEarningsMinor: priceMinor - platformFeeMinor,
          cancelledAt,
          cancellationReason: cancelledAt ? "Cancelled by student" : null,
          createdAt: bookedAt,
          lessonSession: {
            create:
              kind === "past"
                ? { status: LessonStatus.COMPLETED, startedAt: slot.start, completedAt: slot.end }
                : { status: kind === "upcoming" ? LessonStatus.SCHEDULED : LessonStatus.CANCELLED },
          },
          payments: {
            create: {
              provider: "DEVELOPMENT_MOCK",
              status: cancelledAt ? PaymentStatus.REFUNDED : PaymentStatus.CAPTURED,
              amountMinor: priceMinor,
              currency: "USD",
              idempotencyKey: `fake-${plan.studentId}-${slot.start.toISOString()}`,
              authorizedAt: bookedAt,
              capturedAt: bookedAt,
              createdAt: bookedAt,
              events: { create: [{ type: PaymentEventType.CAPTURED, payload: { developmentStub: true, fakeData: true }, occurredAt: bookedAt }] },
            },
          },
        },
        include: { payments: true },
      });
      const payment = booking.payments[0];
      await prisma.payment.update({ where: { id: payment.id }, data: { providerReference: `mock_${booking.id}` } });

      if (cancelledAt) {
        await prisma.refund.create({
          data: { paymentId: payment.id, providerReference: `mock_refund_${payment.id}`, status: RefundStatus.COMPLETED, amountMinor: priceMinor, currency: "USD", reason: "Booking cancelled by student", createdAt: cancelledAt, completedAt: cancelledAt },
        });
        await prisma.paymentEvent.create({ data: { paymentId: payment.id, type: PaymentEventType.REFUND_COMPLETED, payload: { developmentStub: true, fakeData: true }, occurredAt: cancelledAt } });
        counts.cancelled += 1;
      } else if (kind === "upcoming") {
        counts.confirmed += 1;
      } else {
        counts.completed += 1;
        if (random() < 0.75) {
          await prisma.review.create({
            data: { bookingId: booking.id, authorId: plan.studentId, tutorId: tutor.userId, rating: pick([5, 5, 5, 4, 4, 3]), comment: pick(reviewComments), createdAt: new Date(slot.end.getTime() + 3_600_000) },
          });
          counts.reviews += 1;
        }
      }
    }
  }

  // Group courses with paid seats; a course whose seats are all taken has started.
  const groupCounts = { courses: 0, seats: 0 };
  for (const [index, group] of groupCourses.entries()) {
    const tutorId = group.tutor === "demo" ? demoTutor?.id : tutorRows[tutors.findIndex((tutor) => tutor.key === group.tutor)]?.userId;
    if (!tutorId) continue;
    const sessions: { startsAt: Date; endsAt: Date }[] = [];
    for (let day = group.firstDay; sessions.length < group.sessions; day += 1) {
      const startsAt = new Date();
      startsAt.setUTCDate(startsAt.getUTCDate() + day);
      if (![5, 6].includes(startsAt.getUTCDay())) continue;
      startsAt.setUTCHours(8 + index * 2, 0, 0, 0); // 10:00, 12:00, … Cairo time
      const endsAt = new Date(startsAt.getTime() + group.minutes * 60_000);
      if (isFree(tutorId, startsAt, endsAt)) sessions.push({ startsAt, endsAt });
    }
    // Seats go only to students who are free for every session (the same no-clash rule the API enforces).
    const freeForAll = (studentId: string) => sessions.every((session) => isFree(studentId, session.startsAt, session.endsAt));
    const pool = [...studentIds].sort(() => random() - 0.5);
    const members = [...(group.demoStudent ? demoStudents.slice(0, 1).map((row) => row.id) : []), ...pool].filter(freeForAll).slice(0, group.seats + (group.withdrawn ?? 0));
    for (const studentId of members.slice(0, Math.min(group.seats, members.length))) for (const session of sessions) reserve(studentId, session.startsAt, session.endsAt);
    for (const session of sessions) reserve(tutorId, session.startsAt, session.endsAt);
    const paid = Math.min(group.seats, members.length);
    const full = paid >= group.capacity;
    const paidAts = members.map(() => new Date(Date.now() - between(1, 9) * 86_400_000 - between(0, 23) * 3_600_000)).sort((a, b) => a.getTime() - b.getTime());
    const fee = Math.round((group.priceMinor * 1500) / 10_000);
    await prisma.course.create({
      data: {
        tutorId, title: group.title, description: group.description, kind: CourseKind.GROUP, capacity: group.capacity, priceMinor: group.priceMinor, currency: "USD",
        status: full ? CourseStatus.STARTED : CourseStatus.OPEN, startedAt: full ? paidAts[paid - 1] : null,
        createdAt: new Date(paidAts[0].getTime() - 2 * 86_400_000),
        sessions: { create: sessions },
        enrollments: {
          create: members.map((studentId, seat) => {
            const left = seat >= paid;
            const leftAt = left ? new Date(paidAts[seat].getTime() + 86_400_000) : null;
            return {
              studentId, status: left ? EnrollmentStatus.CANCELLED : EnrollmentStatus.ACTIVE, priceMinor: group.priceMinor, currency: "USD",
              commissionBasisPoints: 1500, platformFeeMinor: fee, tutorEarningsMinor: group.priceMinor - fee,
              paymentReference: `fake-course-${randomUUID()}`, paidAt: paidAts[seat], createdAt: paidAts[seat],
              cancelledAt: leftAt, refundedAt: leftAt, cancellationReason: left ? "انسحب الطالب قبل بداية الكورس" : null,
            };
          }),
        },
      },
    });
    groupCounts.courses += 1;
    groupCounts.seats += paid;
  }

  // Ratings of the fake tutors follow their real reviews (the demo tutor keeps its seeded figures).
  for (const tutor of tutorRows) {
    const stats = await prisma.review.aggregate({ where: { tutorId: tutor.userId, isVisible: true }, _avg: { rating: true }, _count: true });
    await prisma.tutorProfile.update({
      where: { id: tutor.profileId },
      data: { reviewCount: stats._count, averageRating: stats._avg.rating === null ? null : Math.round(stats._avg.rating * 100) / 100 },
    });
  }

  console.info(
    `Seeded FAKE development data: ${tutorRows.length} tutors, ${studentIds.length} students, ` +
      `${tutorRows.reduce((sum, tutor) => sum + tutor.courseIds.length, 0) + (demoTutor ? demoTutorCourses.length : 0)} courses, ` +
      `${counts.completed} completed + ${counts.confirmed} upcoming + ${counts.cancelled} cancelled bookings (${counts.inCourse} in a course), ${counts.reviews} reviews, ` +
      `${groupCounts.courses} group courses with ${groupCounts.seats} paid seats. Password: Demo123!`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "argon2";
import { ApplicationStatus, PrismaClient, RoleName, TutorProfileStatus } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  await Promise.all(
    Object.values(RoleName).map((name) =>
      prisma.role.upsert({
        where: { name },
        update: {},
        create: { name, description: `${name.toLowerCase()} platform role` },
      }),
    ),
  );

  const languages = [
    { code: "ar", nameEn: "Arabic", nameAr: "العربية" },
    { code: "en", nameEn: "English", nameAr: "الإنجليزية" },
    { code: "fr", nameEn: "French", nameAr: "الفرنسية" },
    { code: "de", nameEn: "German", nameAr: "الألمانية" },
    { code: "es", nameEn: "Spanish", nameAr: "الإسبانية" },
  ];

  await Promise.all(
    languages.map((language) =>
      prisma.language.upsert({
        where: { code: language.code },
        update: language,
        create: language,
      }),
    ),
  );

  if (process.env.NODE_ENV === "production") {
    console.info("Reference data seeded. Demo accounts are disabled in production.");
    return;
  }

  const roleRows = await prisma.role.findMany();
  const roles = Object.fromEntries(roleRows.map((role) => [role.name, role.id])) as Record<RoleName, string>;
  const demoPasswordHash = await hash("Demo123!", { type: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  const demoUsers = [
    { email: "student@maharat.local", displayName: "سارة أحمد", role: RoleName.STUDENT },
    { email: "student2@maharat.local", displayName: "عمر علي", role: RoleName.STUDENT },
    { email: "tutor@maharat.local", displayName: "يوسف خالد", role: RoleName.TUTOR },
    { email: "admin@maharat.local", displayName: "مدير المنصة", role: RoleName.ADMIN },
  ];

  const users = new Map<string, { id: string }>();
  for (const demo of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: demo.email },
      update: { displayName: demo.displayName },
      create: { email: demo.email, displayName: demo.displayName, passwordHash: demoPasswordHash, emailVerifiedAt: new Date() },
    });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: roles[demo.role] } },
      update: {},
      create: { userId: user.id, roleId: roles[demo.role] },
    });
    users.set(demo.email, user);
  }

  for (const email of ["student@maharat.local", "student2@maharat.local"]) {
    const student = users.get(email)!;
    await prisma.studentProfile.upsert({
      where: { userId: student.id },
      update: { timeZone: "Africa/Cairo", nativeLanguage: "ar" },
      create: { userId: student.id, timeZone: "Africa/Cairo", nativeLanguage: "ar" },
    });
  }

  const tutorUser = users.get("tutor@maharat.local")!;
  const tutorProfile = await prisma.tutorProfile.upsert({
    where: { userId: tutorUser.id },
    update: {
      headline: "مدرّس لغة إنجليزية معتمد للمحادثة وIELTS",
      biography: "أساعد المتعلمين على التحدث بثقة من خلال دروس عملية وخطة واضحة تناسب أهدافهم.",
      status: TutorProfileStatus.APPROVED,
      hourlyRateMinor: 1800,
      currency: "USD",
      averageRating: 4.9,
      reviewCount: 126,
      approvedAt: new Date(),
    },
    create: {
      userId: tutorUser.id,
      slug: "youssef-khaled",
      headline: "مدرّس لغة إنجليزية معتمد للمحادثة وIELTS",
      biography: "أساعد المتعلمين على التحدث بثقة من خلال دروس عملية وخطة واضحة تناسب أهدافهم.",
      timeZone: "Africa/Cairo",
      hourlyRateMinor: 1800,
      currency: "USD",
      status: TutorProfileStatus.APPROVED,
      averageRating: 4.9,
      reviewCount: 126,
      approvedAt: new Date(),
    },
  });

  const english = await prisma.language.findUniqueOrThrow({ where: { code: "en" } });
  await prisma.tutorLanguage.upsert({
    where: { tutorProfileId_languageId: { tutorProfileId: tutorProfile.id, languageId: english.id } },
    update: { proficiency: 5, isNative: false },
    create: { tutorProfileId: tutorProfile.id, languageId: english.id, proficiency: 5, isNative: false },
  });

  const existingRule = await prisma.availabilityRule.findFirst({ where: { tutorProfileId: tutorProfile.id, dayOfWeek: 1 } });
  if (!existingRule) {
    await prisma.availabilityRule.create({
      data: { tutorProfileId: tutorProfile.id, dayOfWeek: 1, startMinute: 600, endMinute: 1260, timeZone: "Africa/Cairo", effectiveFrom: new Date("2026-01-01") },
    });
  }

  // Pending tutor applicants for the admin review queue. Created once; an admin decision is never reset by re-seeding.
  const applicants = [
    {
      email: "applicant.ar@maharat.local",
      displayName: "نور محمود",
      slug: "nour-mahmoud",
      headline: "معلّمة لغة عربية لغير الناطقين بها",
      biography: "أدرّس العربية الفصحى واللهجة المصرية للمبتدئين والمتوسطين بأسلوب تواصلي يعتمد على مواقف الحياة اليومية.",
      hourlyRateMinor: 1500,
      languageCode: "ar",
      isNative: true,
    },
    {
      email: "applicant.en@maharat.local",
      displayName: "Daniel Smith",
      slug: "daniel-smith",
      headline: "Business English and interview preparation coach",
      biography: "I help professionals prepare for interviews, presentations and meetings with practical, feedback-driven English lessons.",
      hourlyRateMinor: 2200,
      languageCode: "en",
      isNative: true,
    },
  ];
  for (const applicant of applicants) {
    const user = await prisma.user.upsert({
      where: { email: applicant.email },
      update: { displayName: applicant.displayName },
      create: { email: applicant.email, displayName: applicant.displayName, passwordHash: demoPasswordHash, emailVerifiedAt: new Date() },
    });
    const profile = await prisma.tutorProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        slug: applicant.slug,
        headline: applicant.headline,
        biography: applicant.biography,
        timeZone: "Africa/Cairo",
        hourlyRateMinor: applicant.hourlyRateMinor,
        currency: "USD",
        status: TutorProfileStatus.PENDING_APPROVAL,
      },
    });
    const language = await prisma.language.findUniqueOrThrow({ where: { code: applicant.languageCode } });
    await prisma.tutorLanguage.upsert({
      where: { tutorProfileId_languageId: { tutorProfileId: profile.id, languageId: language.id } },
      update: {},
      create: { tutorProfileId: profile.id, languageId: language.id, proficiency: 5, isNative: applicant.isNative },
    });
    const hasApplication = await prisma.tutorApplication.findFirst({ where: { applicantId: user.id } });
    if (!hasApplication) {
      await prisma.tutorApplication.create({
        data: { applicantId: user.id, status: ApplicationStatus.SUBMITTED, submittedAt: new Date() },
      });
    }
  }

  console.info("Seeded roles, languages, and DEVELOPMENT-ONLY demo accounts (password: Demo123!).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());


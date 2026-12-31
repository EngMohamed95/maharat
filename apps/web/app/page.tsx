"use client";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck,
  Search,
  Video,
  Users,
  Check,
  Languages,
  ArrowUpRight,
  AudioLines,
  BookOpenCheck,
  Plus,
} from "lucide-react";
import { AccountMenu, GuestOnly } from "../components/account";
import { Brand, Language, useText } from "../components/ui";
import { MobileMenu } from "../components/mobile-menu";
import { TutorExplorer, useTutors } from "../components/tutor-explorer";
import { GroupCoursesSection } from "../components/group-courses";
import "./home.css";

export default function Home() {
  const t = useText(),
    directory = useTutors();
  const { languages } = directory;
  const explore = t("استكشف المدرّسين", "Explore tutors"),
    how = t("كيف تعمل المنصة؟", "How it works"),
    join = t("انضم كمدرّس", "Become a tutor"),
    groups = t("كورسات جماعية", "Group courses");
  const steps = [
    [
      t("اختار المدرّس", "Find your tutor"),
      t("قارن التخصصات واقرأ نبذة كل مدرّس.", "Compare subjects and teaching styles."),
    ],
    [
      t("احجز الوقت المناسب", "Pick a time"),
      t("حدّد مدة الدرس واختار موعدك من الأوقات المتاحة.", "Choose a lesson length and an available time."),
    ],
    [
      t("ابدأ الدرس", "Join your lesson"),
      t(
        "افتح تفاصيل الدرس من لوحة الطالب وادخل الفصل.",
        "Open the lesson in your dashboard to enter the classroom.",
      ),
    ],
  ];
  const faq = [
    [
      t("إزاي أختار المدرّس؟", "How do I choose a tutor?"),
      t(
        "ابحث باللغة أو اسم الكورس وراجع خبرة المعلم ومواعيده.", "Search by language or course to compare experience and availability.",
      ),
    ],
    [
      t("مدة الدرس الفردي قد إيه؟", "How long is a private lesson?"),
      t(
        "اختار ٣٠ أو ٦٠ أو ٩٠ دقيقة واحجز مجانًا.", "Choose 30, 60 or 90 minutes and book for free.",
      ),
    ],
    [
      t("هلاقي دروسي فين؟", "Where can I see my lessons?"),
      t(
        "بعد تسجيل الدخول افتح حجوزاتي ومواعيدي من لوحة الطالب.",
        "Sign in and open Bookings in your student dashboard.",
      ),
    ],
  ];
  return (
    <main className="home-page">
      <header>
        <nav className="wrap">
          <MobileMenu />
          <Brand />
          <div className="nav-links">
            <a href="#tutors">{explore}</a>
            <a href="#groups">{groups}</a>
            <a href="#how">{how}</a>
            <GuestOnly>
              <Link href="/register?kind=tutor">{join}</Link>
            </GuestOnly>
          </div>
          <Language />
          <AccountMenu />
        </nav>
      </header>
      <section className="intro wrap">
        <div className="pitch">
          <span className="tag">
            <Video size={18} />
            {t("دروس فردية مباشرة أونلاين", "Live one-to-one lessons")}
          </span>
          <h1>
            {t("اتعلّم مع المدرّس", "The right tutor,")}
            <br />
            <em>{t("المناسب ليك،", "at the right time")}</em>
            <br />
            {t("في الوقت اللي يناسبك.", "for you.")}
          </h1>
          <p>
            {t(
              "اختار مدرّسك حسب هدفك، واحجز درس فردي مجاني أونلاين في الميعاد اللي تختاره.",
              "Find a tutor who fits your goals. Book a free private online lesson on your schedule.",
            )}
          </p>
          <form action="/#tutors" method="get">
            <label>
              <Languages size={21} />
              <select name="language" aria-label={t("اختار اللغة", "Choose language")}>
                <option value="all">{t("كل اللغات", "All languages")}</option>
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {t(l.nameAr, l.nameEn)}
                  </option>
                ))}
              </select>
            </label>
            <input
              name="q"
              aria-label={t("التخصص", "Subject")}
              placeholder={t("مادة أو تخصص", "Subject or skill")}
            />
            <button className="btn">
              <Search size={19} />
              {t("ابحث عن مدرّس", "Find a tutor")}
            </button>
          </form>
        </div>
        <div className="lesson-photo">
          <Image
            src="/lesson.png"
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(min-width:1024px) 520px, 92vw"
            alt={t("مدرّسة أثناء درس أونلاين", "Tutor teaching an online lesson")}
          />
          <span className="live">
            <i />
            {t("درس مباشر", "Live lesson")}
          </span>
          <div className="float-time">
            <CalendarCheck />
            <div>
              {t("مواعيد مرنة", "Flexible scheduling")}
              <small>{t("٣٠، ٦٠ أو ٩٠ دقيقة", "30, 60 or 90 minutes")}</small>
            </div>
          </div>
          <AudioLines className="wave" />
        </div>
      </section>
      {languages.length > 0 && (
        <section id="languages" className="wrap">
          <h2>{t("اختار لغة تتعلّمها", "Choose a language")}</h2>
          <div className="subjects">
            {languages.map((l) => (
              <a key={l.code} href={"/?language=" + encodeURIComponent(l.code) + "#tutors"}>
                <span>{l.code.toUpperCase()}</span>
                {t(l.nameAr, l.nameEn)}
                <ArrowUpRight size={18} />
              </a>
            ))}
          </div>
        </section>
      )}
      <TutorExplorer directory={directory} />
      <GroupCoursesSection />
      <section className="wrap" id="how">
        <h2>{how}</h2>
        <div className="steps">
          {steps.map(([title, desc], i) => {
            const Icon = [Users, CalendarCheck, Video][i];
            return (
              <article key={title} className="card">
                <Icon />
                <h3>
                  {i + 1}. {title}
                </h3>
                <p>{desc}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="why">
        <div className="wrap">
          <h2>{t("ليه مهارات؟", "Why Maharat?")}</h2>
          {[
            t("درس مخصص ليك", "Personal attention"),
            t("مواعيد مرنة", "Flexible times"),
            t("اختيار المدرّس", "Tutor choice"),
            t("فصل أونلاين", "Online classroom"),
          ].map((x) => (
            <span key={x}>
              <Check />
              {x}
            </span>
          ))}
        </div>
      </section>
      <GuestOnly>
        <section className="wrap teach">
          <BookOpenCheck size={40} />
          <h2>{t("شارك خبرتك ودرّس مع مهارات", "Share your expertise on Maharat")}</h2>
          <Link className="btn" href="/register?kind=tutor">
            {join}
          </Link>
        </section>
      </GuestOnly>
      <section className="wrap faq">
        <h2>{t("أسئلة شائعة", "Common questions")}</h2>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus size={20} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        <div className="wrap">
          <Brand />
          <a href="#tutors">{explore}</a>
          <a href="#groups">{groups}</a>
          <a href="#how">{how}</a>
          <Link href="/login">{t("تسجيل الدخول", "Log in")}</Link>
          <Link href="/terms">{t("الشروط", "Terms")}</Link>
          <Link href="/privacy">{t("الخصوصية", "Privacy")}</Link>
          <Link href="/refunds">{t("الإلغاء والاسترجاع", "Cancellation")}</Link>
          <small>© 2026 Maharat</small>
        </div>
      </footer>
    </main>
  );
}

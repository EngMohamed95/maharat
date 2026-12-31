"use client";
import Link from "next/link";
import { LEGAL_UPDATED, OPERATOR, SUPPORT_EMAIL } from "../lib/legal";
import { Brand, Language, useText } from "./ui";

type Page = "terms" | "privacy" | "refunds";
type Section = [title: string, points: string[]];

export function Legal({ page }: { page: Page }) {
  const t = useText();
  const operator = OPERATOR || t("منصة مهارات", "Maharat");
  const titles: Record<Page, string> = {
    terms: t("الشروط والأحكام", "Terms and conditions"),
    privacy: t("سياسة الخصوصية", "Privacy policy"),
    refunds: t("سياسة الإلغاء والاسترجاع", "Cancellation and refund policy"),
  };
  const content: Record<Page, Section[]> = {
    terms: [
      [
        t("عن المنصة", "About the service"),
        [
          t(
            "مهارات منصة بتوصّل الطلاب بمدرّسين مستقلين لدروس فردية وكورسات جماعية أونلاين. المدرّس مسؤول عن محتوى الدرس وجودته.",
            "Maharat connects students with independent tutors for one-to-one lessons and group courses online. Tutors are responsible for the content and quality of their lessons.",
          ),
          t("يدير المنصة: " + operator + ".", "The service is operated by " + operator + "."),
        ],
      ],
      [
        t("الحساب", "Your account"),
        [
          t(
            "لازم تكتب بيانات صحيحة، وتحافظ على سرية كلمة المرور، وما تشاركش حسابك.",
            "Provide accurate details, keep your password private and do not share your account.",
          ),
          t(
            "لو سنك أقل من ١٨ سنة، لازم موافقة ولي أمرك وإشرافه على استخدام الحساب.",
            "If you are under 18, a parent or guardian must agree and supervise your use of the account.",
          ),
          t(
            "نقدر نوقف أي حساب يخالف الشروط أو يضر بمستخدمين آخرين.",
            "We may suspend accounts that break these terms or harm other users.",
          ),
        ],
      ],
      [
        t("الحجز", "Booking"),
        [
          t(
            "الدروس والكورسات على المنصة مجانية حاليًا، ومفيش أي مبالغ بتتخصم. لو ده اتغيّر، السعر هيظهر لك قبل تأكيد الحجز.",
            "Lessons and courses are currently free and nothing is charged. If that changes, the price will be shown before you confirm a booking.",
          ),
          t("المواعيد بتظهر بتوقيت جهازك.", "Times are shown in your device's time zone."),
          t(
            "الإلغاء والاسترجاع حسب سياسة الإلغاء والاسترجاع.",
            "Cancellations and refunds follow the cancellation and refund policy.",
          ),
        ],
      ],
      [
        t("للمدرّسين", "For tutors"),
        [
          t(
            "بنراجع طلب التدريس قبل نشر الملف، ونقدر نرفضه أو نوقفه.",
            "We review tutor applications before publishing a profile and may decline or suspend it.",
          ),
          t(
            "التزم بمواعيدك المنشورة، وألغِ بدري لو مش هتقدر تحضر.",
            "Keep to the hours you publish and cancel early if you cannot attend.",
          ),
        ],
      ],
      [
        t("السلوك المقبول", "Acceptable use"),
        [
          t(
            "ممنوع الإساءة والتحرش والمحتوى المخالف للقانون، وممنوع تسجيل الدرس بدون موافقة الطرف الآخر.",
            "Abuse, harassment and unlawful content are not allowed. Do not record a lesson without the other person's consent.",
          ),
        ],
      ],
      [
        t("حدود الخدمة", "Limits of the service"),
        [
          t(
            "بنحاول نحافظ على استمرار الخدمة، لكن جودة الاتصال بتعتمد كمان على شبكة الطرفين. ما بنضمنش نتيجة دراسية معينة.",
            "We work to keep the service available, but call quality also depends on both participants' networks. We do not guarantee a particular learning result.",
          ),
          t(
            "لو غيّرنا الشروط تغييرًا جوهريًا، هنعلن عنه على المنصة قبل ما يسري.",
            "If we change these terms in a significant way, we will announce it on the platform before it takes effect.",
          ),
        ],
      ],
    ],
    privacy: [
      [
        t("البيانات اللي بنجمعها", "What we collect"),
        [
          t(
            "بيانات الحساب: الاسم، البريد، المنطقة الزمنية، والصورة والنبذة لو أضفتهم. كلمة المرور بتتخزن مشفّرة ومحدش يقدر يقراها.",
            "Account details: name, email, time zone, and your photo and bio if you add them. Passwords are stored only as a one-way hash.",
          ),
          t(
            "بيانات الاستخدام: الحجوزات، التقييمات، وملاحظات المدرّس. رسائل شات الكورس، ومنها رسائل فصل الفيديو الجماعي، بتتحفظ وبيشوفها المدرس والطلاب المسجلين في الكورس.",
            "Activity: bookings, reviews and tutor notes. Course chat messages, including those sent in the group video classroom, are saved and visible to the tutor and enrolled students.",
          ),
          t(
            "بيانات الأمان: عنوان IP ونوع المتصفح عند تسجيل الدخول.",
            "Security data: IP address and browser type when you sign in.",
          ),
        ],
      ],
      [
        t("الفصل الأونلاين", "The online classroom"),
        [
          t(
            "الصوت والصورة مشفّرين بين الطرفين، والمنصة ما بتسجلش الدروس. رسائل محادثة الدرس الفردي بتختفي لما تخرج.",
            "Audio and video are encrypted between participants and the platform does not record lessons. Chat in one-to-one lessons disappears when you leave.",
          ),
          t(
            "عشان الاتصال يتم مباشرة، عنوان IP بتاعك ممكن يظهر تقنيًا للطرف الآخر ولخدمات توصيل المكالمات.",
            "To connect directly, your IP address may be technically visible to the other participant and to call connection services.",
          ),
        ],
      ],
      [
        t("بنستخدم البيانات في إيه", "How we use it"),
        [
          t(
            "تشغيل حسابك وحجوزاتك، إرسال رسائل التأكيد والتذكير، حماية الحسابات، وحل المشاكل.",
            "To run your account and bookings, send confirmations and reminders, protect accounts and resolve problems.",
          ),
          t("ما بنبيعش بياناتك.", "We do not sell your data."),
        ],
      ],
      [
        t("مين بيشوف إيه", "Who can see it"),
        [
          t(
            "ملف المدرّس (الاسم والصورة والنبذة والتقييم) ظاهر للجميع. الطالب بيظهر اسمه لمدرّسيه.",
            "Tutor profiles (name, photo, bio and rating) are public. Tutors see the names of their students.",
          ),
          t(
            "مزوّدو الاستضافة والبريد وتوصيل المكالمات بيعالجوا البيانات اللازمة لخدمتهم فقط.",
            "Our hosting, email and call connection providers process only the data their service needs.",
          ),
        ],
      ],
      [
        t("ملفات الارتباط", "Cookies"),
        [
          t(
            "بنستخدم ملفات ضرورية بس: جلسة الدخول، الحماية من الطلبات المزوّرة، واللغة. مفيش ملفات إعلانات.",
            "We use only necessary cookies: your sign-in session, protection against forged requests, and language. There are no advertising cookies.",
          ),
        ],
      ],
      [
        t("حقوقك", "Your choices"),
        [
          t(
            "تقدر تعدّل بياناتك من صفحة حسابك، وتطلب نسخة منها أو حذفها عن طريق التواصل معنا. ممكن نحتفظ بسجلات الحجز للمدة اللي يطلبها القانون.",
            "You can edit your details from your account page and contact us for a copy or deletion. We may keep booking records for as long as the law requires.",
          ),
        ],
      ],
    ],
    refunds: [
      [
        t("الأسعار حاليًا", "Current prices"),
        [
          t(
            "كل الدروس والكورسات مجانية حاليًا، فمفيش مبالغ مدفوعة تحتاج استرجاع. قبل تشغيل أي دفع هننشر هنا شروط الاسترجاع وطريقته.",
            "All lessons and courses are currently free, so there are no payments to refund. Refund terms will be published here before any paid booking is offered.",
          ),
        ],
      ],
      [
        t("إلغاء الدروس الفردية", "Cancelling one-to-one lessons"),
        [
          t(
            "الطالب أو المدرّس يقدر يلغي قبل بداية الدرس من صفحة الدرس.",
            "The student or the tutor can cancel from the lesson page before it starts.",
          ),
          t(
            "بعد بداية الدرس، الإلغاء من الحساب مش متاح.",
            "Once the lesson has started it can no longer be cancelled from your account.",
          ),
        ],
      ],
      [
        t("لو المدرّس ما حضرش أو حصلت مشكلة", "If the tutor did not attend or something went wrong"),
        [
          t(
            "تواصل معنا واكتب اسم المدرّس وموعد الدرس، وهنراجع الحالة.",
            "Contact us with the tutor's name and the lesson time and we will review it.",
          ),
        ],
      ],
    ],
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <nav className="flex items-center justify-between">
        <Brand />
        <Language />
      </nav>
      <article className="mt-8 rounded-3xl bg-white p-6 leading-8 shadow-card sm:p-10">
        <h1 className="text-3xl font-black">{titles[page]}</h1>
        <p className="mt-2 text-sm text-ink/60">
          {t("آخر تحديث ", "Last updated ")}
          <bdi>{LEGAL_UPDATED}</bdi>
        </p>
        {content[page].map(([title, points]) => (
          <section key={title} className="mt-8">
            <h2 className="text-xl font-black">{title}</h2>
            {points.map((point) => (
              <p key={point} className="mt-2">
                {point}
              </p>
            ))}
          </section>
        ))}
        <section className="mt-8">
          <h2 className="text-xl font-black">{t("تواصل معنا", "Contact us")}</h2>
          <p className="mt-2">
            {SUPPORT_EMAIL ? (
              <a className="font-bold text-teal underline" href={"mailto:" + SUPPORT_EMAIL}>
                <bdi>{SUPPORT_EMAIL}</bdi>
              </a>
            ) : (
              t("بيانات التواصل لم تُنشر بعد.", "Contact details have not been published yet.")
            )}
          </p>
        </section>
        <nav className="mt-10 flex flex-wrap gap-5 border-t border-ink/10 pt-5 font-bold text-teal">
          {(Object.keys(titles) as Page[])
            .filter((key) => key !== page)
            .map((key) => (
              <Link key={key} href={"/" + key}>
                {titles[key]}
              </Link>
            ))}
        </nav>
      </article>
    </main>
  );
}

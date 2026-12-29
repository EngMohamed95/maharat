import { LessonReminder } from "../components/lesson-reminder";
import { CourseRing } from "../components/course-ring";
import { AccountProvider } from "../components/account";
import type { Metadata } from "next";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-700.css";
import "./globals.css";
import "./design.css";
import "./directory.css";
import "./flow.css";
import "./workspace.css";
import "./identity.css";
import { cookies } from "next/headers";
import { LocaleProvider } from "../components/ui";

export const metadata: Metadata = {
  icons: { icon: "/favicon.ico" },
  title: "مهارات | دروس فردية أونلاين",
  description: "قارن بين المعلّمين واحجز درسك مجانًا في الموعد المناسب لك.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const en = (await cookies()).get("maharat_locale")?.value === "en";
  return (
    <html lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"}>
      <body>
        <LocaleProvider en={en}>
          <AccountProvider>
            {children}
            <LessonReminder />
            <CourseRing />
          </AccountProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}

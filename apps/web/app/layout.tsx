import { LessonReminder } from "../components/lesson-reminder";
import { AccountProvider } from "../components/account";
import type { Metadata } from "next";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "@fontsource/cairo/800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "مهارات | دروس فردية أونلاين",
  description: "قارن بين المعلّمين واحجز درسك بالموعد والسعر المناسبين لك.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body><AccountProvider>{children}<LessonReminder /></AccountProvider></body>
    </html>
  );
}


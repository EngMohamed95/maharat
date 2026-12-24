"use client";
import { Brand, Language, useText } from "../components/ui";
import Link from "next/link";
export default function NotFound() {
  const t = useText();
  return (
    <main className="wrap py-10">
      <nav className="flex justify-between">
        <Brand />
        <Language />
      </nav>
      <section className="card mx-auto my-16 max-w-xl text-center">
        <strong className="text-teal">404</strong>
        <h1 className="text-3xl my-6">{t("الصفحة غير موجودة", "Page not found")}</h1>
        <Link href="/" className="btn">
          {t("العودة للرئيسية", "Go to homepage")}
        </Link>
      </section>
    </main>
  );
}

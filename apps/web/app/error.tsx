"use client";
import { Notice, useText } from "../components/ui";
export default function ErrorState({ reset }: { reset: () => void }) {
  const t = useText();
  return (
    <main className="wrap py-16">
      <Notice error>
        <h1 className="text-2xl mb-4">{t("تعذّر عرض الصفحة", "Unable to display this page")}</h1>
        <button className="btn" onClick={reset}>
          {t("حاول تاني", "Try again")}
        </button>
      </Notice>
    </main>
  );
}

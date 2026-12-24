"use client";
import Image from "next/image";
import { Brand, Language, useText } from "./ui";
import { useState, type ReactNode } from "react";
export function AuthFrame({ children }: { children: ReactNode }) {
  const t = useText();
  return (
    <main className="auth">
      <div>
        <nav className="flex items-center justify-between">
          <Brand />
          <Language />
        </nav>
        {children}
      </div>
      <aside>
        <div className="relative h-full"><Image src="/lesson.png" alt="" fill loading="eager" sizes="(min-width:1024px) 50vw, 1px" className="object-cover" /></div>
        <p>{t("كل درس خطوة أقرب لهدفك.", "One lesson closer to your goal.")}</p>
      </aside>
    </main>
  );
}
export function useValidation() {
  const [errors, set] = useState<Record<string, string>>({});
  const t = useText();
  function check(el: HTMLInputElement | HTMLTextAreaElement) {
    const v = el.validity;
    const message = v.valid
      ? ""
      : v.valueMissing
        ? t("الحقل مطلوب", "This field is required")
        : v.typeMismatch
          ? t("اكتب بريدًا إلكترونيًا صحيحًا", "Enter a valid email address")
          : v.tooShort
            ? t("الحد الأدنى " + el.minLength + " أحرف", "At least " + el.minLength + " characters")
            : t("راجع القيمة المدخلة", "Check this value");
    set((old) => ({ ...old, [el.name]: message }));
  }
  function hint(name: string) {
    return errors[name] ? (
      <small role="alert" id={name + "-hint"} className="block text-rose-700 mt-1">
        {errors[name]}
      </small>
    ) : null;
  }
  return {
    hint,
    bind: (name: string) => ({
      name,
      "aria-invalid": !!errors[name],
      "aria-describedby": errors[name] ? name + "-hint" : undefined,
      onInvalid: (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => check(e.currentTarget),
      onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => check(e.currentTarget),
      onInput: (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (errors[name]) check(e.currentTarget);
      },
    }),
  };
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { apiGet, ApiError, API_URL } from "./api";
import { localText } from "./locale";

export type Money = { currency: string; amountMinor: number };

/** Loads one API path. data is undefined while loading and null after a failure. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>();
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await apiGet<T>(path));
    } catch {
      // A failed refresh keeps what is already on screen.
      setData((old) => old ?? null);
    }
  }, [path]);
  useEffect(() => {
    setData(undefined);
    void reload();
  }, [reload]);
  return { data, reload, setData };
}

export async function apiUpload<T>(path: string, file: Blob, fields: Record<string, string | number>, name?: string): Promise<T> {
  const { csrfToken } = await apiGet<{ csrfToken: string }>("/auth/csrf");
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  form.append("file", file, name ?? (file instanceof File ? file.name : "chunk"));
  const response = await fetch(API_URL + path, { method: "POST", credentials: "include", headers: { "x-csrf-token": csrfToken }, body: form });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, typeof payload?.message === "string" ? payload.message : "");
  return payload as T;
}

export const fileUrl = (id: string, download = false) => API_URL + "/files/" + id + (download ? "?download=1" : "");

/** Messages the API sends in English, as shown to Arabic users. */
const arabic: Record<string, string> = {
  "The tutor changed the lesson price": "المعلّم غيّر سعر الدرس. راجع السعر الجديد وأكّد مرة أخرى.",
  "The package price changed": "سعر الباقة اتغيّر. حدّث الصفحة وراجع السعر الجديد.",
  "No lessons are left in this package": "لا يوجد رصيد دروس في هذه الباقة.",
  "You already had a trial lesson with this tutor": "سبق لك حجز درس تجريبي مع هذا المعلّم.",
  "You have used all your trial lessons": "استخدمت كل الدروس التجريبية المتاحة لك.",
  "This tutor does not offer trial lessons": "هذا المعلّم لا يقدّم درسًا تجريبيًا حاليًا.",
  "This discount code is not valid": "كود الخصم غير صحيح أو منتهي.",
  "You have already used this discount code": "استخدمت كود الخصم هذا من قبل.",
  "This discount code has been used up": "انتهى عدد مرات استخدام كود الخصم.",
  "The amount is below the minimum payment": "المبلغ بعد الخصم أقل من الحد الأدنى للدفع.",
  "Payments are not available": "الدفع غير متاح حاليًا.",
  "The payment provider is not responding": "بوابة الدفع لا تستجيب الآن. حاول بعد قليل.",
  "This payment is no longer open": "انتهت مهلة هذه الفاتورة.",
  "Invalid IBAN": "رقم الآيبان غير صحيح. راجعه وأعد المحاولة.",
  "Add your bank account first": "أضف حسابك البنكي أولًا.",
  "The available balance is below the minimum payout": "الرصيد المتاح أقل من الحد الأدنى للسحب.",
  "Use a YouTube or Vimeo link": "استخدم رابط فيديو من YouTube أو Vimeo.",
  "Too many packages": "وصلت للحد الأقصى من الباقات.",
  "The free month is for new tutors only": "الشهر المجاني متاح مرة واحدة فقط.",
  "This file type is not allowed": "نوع الملف غير مسموح.",
  "File storage is not configured": "رفع الملفات غير مفعّل على الخادم بعد.",
  "You have reached the file limit": "وصلت للحد الأقصى من الملفات.",
  "This document has already been reviewed": "تمت مراجعة هذا المستند ولا يمكن حذفه.",
  "This assignment has already been graded": "تم تصحيح هذا الواجب بالفعل.",
  "The time to dispute this lesson has passed": "انتهت مهلة الاعتراض على هذا الدرس.",
  "This lesson already has a dispute": "يوجد اعتراض مسجّل على هذا الدرس.",
  "AI summaries are not configured": "التلخيص الآلي غير مفعّل على الخادم بعد.",
  "There is no finished recording": "لا يوجد تسجيل مكتمل لهذا الدرس.",
  "The summary is already being prepared": "الملخص قيد التجهيز بالفعل.",
  "This lesson has an open dispute": "على هذا الدرس اعتراض مفتوح، فلا يمكن حذف التسجيل الآن.",
  "Add the payment provider key on the server first": "أضف مفتاح بوابة الدفع على الخادم أولًا.",
  "This code already exists": "هذا الكود موجود بالفعل.",
  "This subject already exists": "هذا التخصص موجود بالفعل.",
  "Enter the bank transfer reference": "اكتب رقم مرجع التحويل البنكي.",
  "This transfer reference was already used": "رقم المرجع مستخدم في تحويل آخر.",
  "This payout has already changed": "حالة هذا التحويل تغيّرت. حدّث الصفحة.",
  "This dispute has already been decided": "تم البت في هذا الاعتراض بالفعل.",
  "This lesson was already cancelled": "هذا الدرس ملغي بالفعل.",
};

export function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return localText("انتهت الجلسة. سجّل الدخول مجددًا.", "Session expired. Sign in again.");
    if (error.status === 413) return localText("حجم الملف أكبر من المسموح (20 ميجابايت).", "The file is larger than the 20 MB limit.");
    if (arabic[error.message]) return localText(arabic[error.message], error.message + ".");
    if (error.status === 400) return localText("راجع البيانات المدخلة.", "Check the values you entered.");
  }
  return localText("تعذّر تنفيذ العملية. حاول مجددًا.", "Could not complete the action. Try again.");
}

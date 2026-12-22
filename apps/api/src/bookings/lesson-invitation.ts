/** Plain-text invitation. Delivery is configured separately. */
export function lessonInvitation(origin:string, encryptedToken:string) {
  const url = new URL("/lessons/"+encodeURIComponent(encryptedToken), origin);
  url.searchParams.set("join","1");
  return {
    subject:"بدأت حصتك الآن على مهارات",
    text:[
      "مرحبًا، حان موعد حصتك على مهارات.",
      "اضغط على الرابط للانضمام إلى الفصل",
      url.href,
      "",
      "سجّل الدخول بالحساب المرتبط بالحجز. الكاميرا والميكروفون مغلقان عند الدخول.",
      "الرابط متاح للطالب والمعلّم حتى نهاية الحصة.",
    ].join("\n"),
  };
}

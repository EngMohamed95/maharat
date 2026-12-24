import { redirect } from "next/navigation";

// Keep old booking links working without choosing a teacher for the student.
export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ tutor?: string | string[]; course?: string }>;
}) {
  const { tutor, course } = await searchParams;
  if (typeof tutor === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(tutor)) {
    redirect("/tutors/" + tutor + (course ? "?course=" + encodeURIComponent(course) : "") + "#booking");
  }
  redirect("/#tutors");
}

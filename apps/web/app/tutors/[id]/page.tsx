import { TutorPageRoute } from "../../../components/student-booking";

export default async function Profile({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ course?: string }>;
}) {
  const { id } = await params;
  const { course } = await searchParams;
  return <TutorPageRoute id={id} course={course} />;
}

import { StudentBookTutor } from "../../../../components/student-booking";

export default async function StudentBookTutorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ course?: string }>;
}) {
  const { id } = await params;
  const { course } = await searchParams;
  return <StudentBookTutor id={id} course={course} />;
}

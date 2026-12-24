import { Lesson } from "../../../components/lesson";

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ confirmed?: string; join?: string }>;
}) {
  const { id } = await params;
  const { join, confirmed } = await searchParams;
  return <Lesson key={id + ":" + join} join={join === "1"} id={id} confirmed={confirmed === "1"} />;
}

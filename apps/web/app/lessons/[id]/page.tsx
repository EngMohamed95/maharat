import { Lesson } from "../../../components/lesson";

export default async function LessonPage({params,searchParams}:{
  params:Promise<{id:string}>; searchParams:Promise<{confirmed?:string}>;
}) {
  const {id}=await params;
  return <Lesson key={id} id={id} confirmed={(await searchParams).confirmed==="1"} />;
}

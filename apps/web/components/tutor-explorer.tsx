"use client";
import { Directory, useTutors } from "./directory";
export { useTutors, type Tutor } from "./directory";
type Props = { base?: string; embedded?: boolean; directory?: ReturnType<typeof useTutors> };
function Standalone(props: Props) {
  const directory = useTutors();
  return <Directory {...props} directory={directory} />;
}
export function TutorExplorer(props: Props) {
  return props.directory ? <Directory {...props} directory={props.directory} /> : <Standalone {...props} />;
}

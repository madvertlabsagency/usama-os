import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Decision Log" };
export default function Page() {
  return <EntityPage defKey="decision" layout="list" />;
}

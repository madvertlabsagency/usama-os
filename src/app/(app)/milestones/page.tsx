import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Milestones" };
export default function Page() {
  return <EntityPage defKey="milestone" layout="list" />;
}

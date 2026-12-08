import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Master Projects" };
export default function Page() {
  return <EntityPage defKey="project" />;
}

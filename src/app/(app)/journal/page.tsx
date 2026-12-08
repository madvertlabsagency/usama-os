import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Founder Journal" };
export default function Page() {
  return <EntityPage defKey="journal" layout="list" />;
}

import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Goals & Targets" };
export default function Page() {
  return <EntityPage defKey="goal" layout="list" />;
}

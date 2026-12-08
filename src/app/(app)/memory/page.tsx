import { EntityPage } from "@/components/entities/entity-page";
export const metadata = { title: "Strategic Memory" };
export default function Page() {
  return (
    <EntityPage
      defKey="memory"
      layout="list"
      description="Everything Founder OS remembers about you, labelled by certainty (confirmed fact, preference, inference, temporary). Correct or delete anything — the AI only uses what is here."
    />
  );
}

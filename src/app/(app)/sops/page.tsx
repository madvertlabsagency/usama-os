import { EntitySection } from "@/components/entities/entity-page";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "SOPs & Systems" };

export default function SopsPage() {
  return (
    <div className="animate-in space-y-10">
      <PageHeader title="SOPs & systems" description="How work gets done, written down once so it can be repeated, delegated and improved. Every SOP edit keeps a version." />
      <EntitySection defKey="sop" title="Standard operating procedures" />
      <EntitySection defKey="system" title="Systems & tools" />
    </div>
  );
}

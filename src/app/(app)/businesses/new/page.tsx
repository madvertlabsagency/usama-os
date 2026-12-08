import { NewBusinessForm } from "@/components/biz/new-business-form";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "Add business" };

export default function NewBusinessPage() {
  return (
    <div className="animate-in mx-auto max-w-3xl">
      <PageHeader title="Add a business" description="Only the name is required. Everything else can be filled in later from the business's Settings tab." />
      <NewBusinessForm />
    </div>
  );
}

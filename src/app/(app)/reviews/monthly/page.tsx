import { ReviewPage } from "@/components/reviews/review-page";

export const metadata = { title: "Monthly Review" };

export default async function MonthlyReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReviewPage kind="monthly" p={(await searchParams).p} />;
}

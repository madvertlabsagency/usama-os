import { ReviewPage } from "@/components/reviews/review-page";

export const metadata = { title: "Weekly Review" };

export default async function WeeklyReviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <ReviewPage kind="weekly" p={(await searchParams).p} />;
}

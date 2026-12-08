import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "Your data" };

export default function DataPage() {
  return (
    <div className="animate-in mx-auto max-w-3xl space-y-4">
      <PageHeader title="Your data" description="Everything in Founder OS belongs to you. Download it at any time." />
      <Card>
        <CardHeader>
          <CardTitle>Full export (JSON)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Businesses, WHYs, goals, milestones, projects, tasks, decisions, notes, finance, KPIs, learning, plans and activity history. Logo image files are not included.</p>
          <a href="/api/export/all" download>
            <Button tabIndex={-1}>
              <Download /> Download JSON
            </Button>
          </a>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Transactions (CSV)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Opens in Excel or Google Sheets. Each amount stays in its own currency.</p>
          <a href="/api/export/transactions" download>
            <Button variant="outline" tabIndex={-1}>
              <Download /> Download CSV
            </Button>
          </a>
        </CardContent>
      </Card>
    </div>
  );
}

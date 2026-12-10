import { NewInvestigationForm } from "@/components/investigations/new-investigation-form";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function NewDashboardInvestigationPage() {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Create Investigation</CardTitle>
          <CardDescription>Start from keywords and seed URLs, then enqueue Exa discovery and Browser Use crawl jobs.</CardDescription>
        </CardHeader>
      </Card>
      <NewInvestigationForm />
    </div>
  );
}

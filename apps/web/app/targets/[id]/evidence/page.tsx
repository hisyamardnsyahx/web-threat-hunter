import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { EvidenceTable } from "@/components/evidence/evidence-table";
import { getTarget } from "@/lib/api";
import { Button } from "@/components/ui/button";

export default async function TargetEvidencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = await getTarget(id);
  if (!target) {
    return (
      <div className="flex h-full flex-col gap-6 p-4 md:p-8 max-w-6xl mx-auto w-full">
        <div className="flex flex-col gap-4">
          <Button variant="ghost" size="sm" asChild className="w-fit mb-2 -ml-3 text-muted-foreground hover:text-foreground">
            <Link href="/dashboard/investigations">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Investigations
            </Link>
          </Button>
          <div className="text-center py-20 bg-muted/20 rounded-xl border border-dashed border-border/50">
             <h2 className="text-xl font-semibold mb-2">Target not found</h2>
             <p className="text-muted-foreground">The API did not return a record for this target.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-6 p-4 md:p-8 lg:gap-8 max-w-6xl mx-auto w-full">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild className="w-fit mb-2 -ml-3 text-muted-foreground hover:text-foreground">
            <Link href={`/dashboard/targets/${id}`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Target Details
            </Link>
          </Button>
        </div>
        <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-4">
          <div className="flex flex-col gap-2">
             <div className="flex items-center gap-3">
               <h1 className="text-3xl font-bold tracking-tight">Evidence: {target.domain}</h1>
             </div>
             <p className="text-muted-foreground max-w-2xl break-all">Detailed evidence associated with the target domain investigation. Collected by autonomous extraction agents.</p>
          </div>
        </div>
      </div>
      <div className="w-full">
        <EvidenceTable evidence={target.evidence || []} screenshots={target.screenshots || []} />
      </div>
    </div>
  );
}

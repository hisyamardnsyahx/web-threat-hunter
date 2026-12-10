import { EvidenceWorkspace } from "@/components/evidence/evidence-workspace";
import { getEvidenceReviewData } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function DashboardEvidencePage() {
  const targets = await getEvidenceReviewData();

  return <EvidenceWorkspace targets={targets} />;
}

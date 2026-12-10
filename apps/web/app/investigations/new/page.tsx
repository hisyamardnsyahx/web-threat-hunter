import { redirect } from "next/navigation";

export default function NewInvestigationRedirectPage() {
  redirect("/dashboard/investigations/new");
}

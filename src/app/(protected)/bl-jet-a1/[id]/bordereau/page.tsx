import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { fetchBlJetA1ById } from "@/actions/bl-jet-a1";
import { BordereauPrintView } from "@/components/bordereau-print-view";

export const dynamic = "force-dynamic";

export default async function BordereauPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const item = await fetchBlJetA1ById(id);
  if (!item || !item.blGenerated) {
    notFound();
  }

  return <BordereauPrintView items={[item]} />;
}

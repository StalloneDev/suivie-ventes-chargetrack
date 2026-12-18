import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { fetchBlJetA1ByIds } from "@/actions/bl-jet-a1";
import { BordereauPrintView } from "@/components/bordereau-print-view";

export const dynamic = "force-dynamic";

export default async function MultiBordereauPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { ids: rawIds } = await searchParams;
  const ids = (rawIds ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    notFound();
  }

  const items = await fetchBlJetA1ByIds(ids);
  if (items.length === 0) {
    notFound();
  }

  return <BordereauPrintView items={items} />;
}

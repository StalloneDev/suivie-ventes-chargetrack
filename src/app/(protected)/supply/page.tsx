import { redirect } from "next/navigation";
import { fetchAllSupply } from "@/actions/supply";
import { getCurrentUser } from "@/lib/auth";
import { SupplyClient } from "@/components/pages/supply-client";

export const dynamic = "force-dynamic";

export default async function SupplyPage() {
  const [user, items] = await Promise.all([
    getCurrentUser(),
    fetchAllSupply(),
  ]);

  if (!user) redirect("/login");

  return <SupplyClient initialItems={items} username={user.username} />;
}

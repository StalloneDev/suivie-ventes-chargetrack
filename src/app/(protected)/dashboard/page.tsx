import { redirect } from "next/navigation";
import { fetchAllBlJetA1 } from "@/actions/bl-jet-a1";
import { fetchAllDelivery } from "@/actions/delivery";
import { fetchAllSupply } from "@/actions/supply";
import { getCurrentUser } from "@/lib/auth";
import { DashboardClient } from "@/components/pages/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [user, supplyItems, deliveryItems, blJetA1Items] = await Promise.all([
    getCurrentUser(),
    fetchAllSupply(),
    fetchAllDelivery(),
    fetchAllBlJetA1(),
  ]);

  if (!user) redirect("/login");

  return (
    <DashboardClient
      supplyItems={supplyItems}
      deliveryItems={deliveryItems}
      blJetA1Items={blJetA1Items}
      username={user.username}
    />
  );
}

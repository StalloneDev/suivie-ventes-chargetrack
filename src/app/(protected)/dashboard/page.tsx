import { redirect } from "next/navigation";
import { fetchAllDelivery } from "@/actions/delivery";
import { fetchAllSupply } from "@/actions/supply";
import { getCurrentUser } from "@/lib/auth";
import { DashboardClient } from "@/components/pages/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [user, supplyItems, deliveryItems] = await Promise.all([
    getCurrentUser(),
    fetchAllSupply(),
    fetchAllDelivery(),
  ]);

  if (!user) redirect("/login");

  return (
    <DashboardClient
      supplyItems={supplyItems}
      deliveryItems={deliveryItems}
      username={user.username}
    />
  );
}

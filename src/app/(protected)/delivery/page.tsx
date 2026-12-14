import { redirect } from "next/navigation";
import { fetchAllDelivery } from "@/actions/delivery";
import { fetchAllTransporters } from "@/actions/transporters";
import { getCurrentUser } from "@/lib/auth";
import { DeliveryClient } from "@/components/pages/delivery-client";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const [user, items, transporters] = await Promise.all([
    getCurrentUser(),
    fetchAllDelivery(),
    fetchAllTransporters(),
  ]);

  if (!user) redirect("/login");

  return (
    <DeliveryClient
      initialItems={items}
      transporters={transporters}
      username={user.username}
    />
  );
}

import { redirect } from "next/navigation";
import { fetchAllDelivery } from "@/actions/delivery";
import { getCurrentUser } from "@/lib/auth";
import { DeliveryClient } from "@/components/pages/delivery-client";

export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  const [user, items] = await Promise.all([
    getCurrentUser(),
    fetchAllDelivery(),
  ]);

  if (!user) redirect("/login");

  return <DeliveryClient initialItems={items} username={user.username} />;
}

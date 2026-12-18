import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  fetchAllBlJetA1,
  fetchJetA1StockSummary,
} from "@/actions/bl-jet-a1";
import { BlJetA1Client } from "@/components/pages/bl-jet-a1-client";

export const dynamic = "force-dynamic";

export default async function BlJetA1Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [items, stock] = await Promise.all([
    fetchAllBlJetA1(),
    fetchJetA1StockSummary(),
  ]);

  return (
    <BlJetA1Client
      initialItems={items}
      initialStock={stock}
      username={user.username}
    />
  );
}

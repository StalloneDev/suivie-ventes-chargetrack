import { redirect } from "next/navigation";
import { fetchAllTransporters } from "@/actions/transporters";
import { getCurrentUser } from "@/lib/auth";
import { TransporterClient } from "@/components/pages/transporter-client";

export const dynamic = "force-dynamic";

export default async function TransporterPage() {
  const [user, transporters] = await Promise.all([
    getCurrentUser(),
    fetchAllTransporters(),
  ]);

  if (!user) redirect("/login");

  return (
    <TransporterClient
      initialTransporters={transporters}
      username={user.username}
    />
  );
}

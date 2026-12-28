import { DashboardClient } from "@/components/DashboardClient";
import { getAppData } from "@/lib/data/queries";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const data = await getAppData();
  return (
    <DashboardClient
      settings={data.settings}
      members={data.members}
      debts={data.debts}
      payments={data.payments}
    />
  );
}

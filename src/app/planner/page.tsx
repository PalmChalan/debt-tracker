import { PlannerClient } from "@/components/PlannerClient";
import { getAppData } from "@/lib/data/queries";

export const dynamic = "force-dynamic";

export default async function PlannerPage() {
  const data = await getAppData();
  return (
    <PlannerClient
      settings={data.settings}
      members={data.members}
      debts={data.debts}
    />
  );
}

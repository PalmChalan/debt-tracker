import { DebtsListClient } from "@/components/DebtsListClient";
import { getAppData } from "@/lib/data/queries";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  const data = await getAppData();
  return (
    <DebtsListClient
      settings={data.settings}
      members={data.members}
      debts={data.debts}
    />
  );
}

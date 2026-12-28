import { notFound } from "next/navigation";
import { DebtDetailClient } from "@/components/DebtDetailClient";
import { getDebtDetailData } from "@/lib/data/queries";

export const dynamic = "force-dynamic";

export default async function DebtDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getDebtDetailData(id);
  if (!data) {
    notFound();
  }

  return (
    <DebtDetailClient
      settings={data.settings}
      members={data.members}
      debt={data.debt}
      payments={data.payments}
      adjustments={data.adjustments}
    />
  );
}

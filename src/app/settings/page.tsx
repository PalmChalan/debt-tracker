import { SettingsClient } from "@/components/SettingsClient";
import { getAppData } from "@/lib/data/queries";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const data = await getAppData();
  return <SettingsClient settings={data.settings} members={data.members} />;
}

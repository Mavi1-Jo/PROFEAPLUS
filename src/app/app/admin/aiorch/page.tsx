import { requireAdmin } from "@/lib/admin-access";
import { getAdminAiorchOverviewService } from "@/lib/ai-orchestration/country-aware/admin-overview";
import { AiorchControlPlane } from "@/components/admin/aiorch-control-plane";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Orquestación IA | Administración Profe A+",
  description: "Panel de control transparente multi-modelo y enrutamiento por país de Profe A+.",
};

export default async function AdminAiorchPage() {
  await requireAdmin();

  const overview = await getAdminAiorchOverviewService("CL");

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 max-w-7xl">
      <AiorchControlPlane initialOverview={overview} />
    </div>
  );
}

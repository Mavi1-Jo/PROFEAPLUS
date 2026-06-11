import { CreditCard } from "lucide-react";
import { ProfeaPlusPlanCard } from "@/components/subscription/profea-plus-plan-card";
import { createClient } from "@/lib/supabase/server";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // We are temporarily hiding the usage limits progress bar and legacy plan details 
  // from the billing page, displaying only the PROFEA+ upcoming plan card.
  
  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <CreditCard className="w-8 h-8" /> Plan y facturación
        </h1>
        <p className="text-muted-foreground mt-2">
          Revisa tu suscripción a Profe A+.
        </p>
      </div>

      <div className="mt-8 flex justify-center">
        <ProfeaPlusPlanCard />
      </div>
    </div>
  );
}

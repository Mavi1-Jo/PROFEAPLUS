import { getTeacherCountryPack } from "@/app/actions/country-pack";
import { CountryPackSelector } from "@/components/country-pack/country-pack-selector";
import { Globe, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { AuthModalTrigger } from "@/components/auth/auth-modal-trigger";
import { AccountCountryConfirm } from "@/components/account/account-country-confirm";
import { getAccountCountryStatus } from "@/app/actions/account-country";

export const metadata = {
  title: "País y Localización Regional",
  description:
    "Configura la escala de calificación, terminología educativa y marco curricular de tu país.",
};

export default async function PaisConfiguracionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { activePack, isConfirmed, availablePacks } = await getTeacherCountryPack();
  const accountCountry = user ? await getAccountCountryStatus() : null;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
          <Globe className="w-8 h-8 text-primary" /> País y Localización Regional
        </h1>
        <p className="text-muted-foreground mt-2">
          Personaliza Profe A+ para adaptar la escala de calificación, el marco ministerial y la terminología educativa a la realidad de tu país.
        </p>
      </div>

      {!user && (
        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 flex items-start gap-3 text-sm">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-foreground">
            <strong>Modo Exploración.</strong> Estás viendo los paquetes regionales disponibles.{" "}
            <AuthModalTrigger mode="signup" className="text-primary underline font-medium">
              Crea tu cuenta gratis
            </AuthModalTrigger>{" "}
            o inicia sesión para fijar tu país y aplicar automáticamente las escalas en tus cursos y evaluaciones.
          </p>
        </div>
      )}

      {/* PROFEA-80: sin país confirmado, el aviso del diseño ya muestra este formulario. */}
      {accountCountry?.isUserConfirmed && (
        <AccountCountryConfirm
          initialCountry={accountCountry.countryCode}
          isUserConfirmed={accountCountry.isUserConfirmed}
        />
      )}

      <CountryPackSelector
        initialActivePack={activePack}
        initialConfirmed={isConfirmed}
        availablePacks={availablePacks}
        isAuthenticated={Boolean(user)}
      />
    </div>
  );
}

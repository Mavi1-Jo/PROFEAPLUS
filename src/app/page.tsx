import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// PROFEA-725: sin sesion, "/" entra a la demo ficticia publica; con sesion va al panel.
export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  redirect(user ? "/app" : "/app/demo-piloto");
}

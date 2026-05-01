"use client";

import { useActionState } from "react";
import { signup } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { BookOpen } from "lucide-react";

export default function SignupPage() {
  const [state, formAction, pending] = useActionState(async (prevState: { error?: string } | null, formData: FormData) => {
    return await signup(formData);
  }, null);

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50">
      <div className="w-full max-w-sm space-y-6">
        {/* Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary shadow-lg shadow-primary/25">
            <BookOpen className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">PROFEA</h1>
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>

        <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
          <form action={formAction}>
            <CardHeader className="pb-4">
              <CardTitle className="text-xl">Crear Cuenta</CardTitle>
              <CardDescription>
                Regístrate gratis y empieza a ahorrar tiempo.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {state?.error && (
                <div className="text-sm font-medium text-destructive bg-destructive/10 p-3 rounded-lg">
                  {state.error}
                </div>
              )}
              <div className="space-y-2">
                <label htmlFor="email" className="text-sm font-medium leading-none">
                  Correo Electrónico
                </label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="profe@ejemplo.cl"
                  required
                  className="bg-card"
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="password" className="text-sm font-medium leading-none">
                  Contraseña
                </label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  required
                  className="bg-card"
                />
              </div>
            </CardContent>
            <CardFooter className="flex flex-col space-y-4">
              <Button className="w-full" type="submit" disabled={pending}>
                {pending ? "Creando cuenta..." : "Crear Cuenta Gratis"}
              </Button>
              <div className="text-sm text-center text-muted-foreground w-full">
                ¿Ya tienes una cuenta?{" "}
                <Link href="/login" className="text-primary hover:underline font-medium">
                  Inicia sesión
                </Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}

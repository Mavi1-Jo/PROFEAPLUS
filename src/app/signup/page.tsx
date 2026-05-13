"use client";

import { BrandLogo } from "@/components/brand-logo";
import { SignupForm } from "@/components/auth/signup-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SignupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-900">
      <div className="w-full max-w-sm space-y-6">

        {/* Branding */}
        <div className="text-center space-y-2">
          <BrandLogo
            href="/app"
            imageClassName="max-h-24 max-w-[280px] mx-auto"
            priority
          />
          <p className="text-sm text-muted-foreground">Tu asistente pedagógico con IA</p>
        </div>

        <Card className="shadow-lg border-0 bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl">Crear Cuenta</CardTitle>
            <CardDescription>
              Regístrate gratis y empieza a ahorrar tiempo.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <SignupForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

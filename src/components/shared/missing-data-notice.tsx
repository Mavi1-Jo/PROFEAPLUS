import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";

/** Aviso para una pantalla que no puede usarse todavía porque faltan cursos o alumnos. */
export function MissingDataNotice({ title, description }: { title: string; description: string }) {
  return (
    <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/30">
      <CardContent className="pt-6 text-center space-y-3">
        <h3 className="font-semibold text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">{description}</p>
        <Link href="/app/cursos" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
          Ir a Cursos y Alumnos →
        </Link>
      </CardContent>
    </Card>
  );
}

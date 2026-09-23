import { RubricEditor } from "@/components/rubrics/rubric-editor";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default function CreateRubricPage() {
  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="mb-6">
        <Link 
          href="/app/evaluaciones/rubricas" 
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-3 text-muted-foreground")}
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Volver a la biblioteca
        </Link>
      </div>
      
      <header>
        <h1 className="text-2xl font-semibold">Nueva rúbrica</h1>
        <p className="text-muted-foreground mt-2">
          Crea una rúbrica personalizada para evaluar a tus estudiantes. Esta rúbrica se guardará en tu biblioteca.
        </p>
      </header>

      <RubricEditor />
    </div>
  );
}

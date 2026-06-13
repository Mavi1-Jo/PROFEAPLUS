import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { SelectedFile } from "./types";
import { Loader2, Sparkles } from "lucide-react";
import { ReactNode } from "react";
import { toast } from "sonner";

interface Step2InputProps {
  authDialog: ReactNode;
  inputText: string;
  setInputText: (val: string) => void;
  selectedFiles: SelectedFile[];
  setSelectedFiles: React.Dispatch<React.SetStateAction<SelectedFile[]>>;
  onBack: () => void;
  onEvaluate: () => void;
  loading: boolean;
}

export function Step2Input({
  authDialog,
  inputText, setInputText,
  selectedFiles, setSelectedFiles,
  onBack, onEvaluate, loading
}: Step2InputProps) {

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);

    files.forEach(file => {
      if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
        toast.error(`El archivo ${file.name} no es válido. Sube imágenes o PDFs.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          const base64Data = result.split(',')[1];
          setSelectedFiles(prev => [...prev, { name: file.name, type: file.type, base64: base64Data }]);
        }
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <>
      {authDialog}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Paso 2: Respuesta del Alumno</CardTitle>
          <CardDescription>Pega el texto, o sube imágenes/PDF del trabajo del alumno.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Pega aquí el texto de la respuesta del alumno (opcional si subes archivos)..."
            className="min-h-[160px] text-base resize-none"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />

          <div className="flex flex-col gap-3">
            <Label className="text-muted-foreground">Archivos Adjuntos</Label>

            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedFiles.map((file, i) => (
                  <div key={i} className="flex items-center gap-2 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900 px-3 py-1.5 rounded-full text-sm text-indigo-700 dark:text-indigo-300">
                    <span className="truncate max-w-[200px]">{file.name}</span>
                    <button onClick={() => removeFile(i)} className="text-indigo-400 hover:text-indigo-700 transition-colors">
                      <span className="sr-only">Quitar {file.name}</span>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <input
                type="file"
                id="file-upload"
                className="hidden"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
              />
              <Label
                htmlFor="file-upload"
                className="inline-flex items-center justify-center rounded-md text-sm font-medium border border-border bg-card hover:bg-accent hover:text-accent-foreground h-9 px-4 py-2 cursor-pointer transition-colors"
              >
                + Adjuntar Imagen/PDF
              </Label>
            </div>
          </div>

        </CardContent>
        <CardFooter className="flex justify-between">
          <Button type="button" variant="outline" onClick={onBack}>Atrás</Button>
          <Button
            type="button"
            onClick={onEvaluate}
            disabled={loading || (!inputText && selectedFiles.length === 0)}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "Evaluando con IA..." : "Evaluar con IA"}
          </Button>
        </CardFooter>
      </Card>
    </>
  );
}

import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { ModeToggle } from "@/components/theme-toggle";
import { AuthModalProvider } from "@/components/auth/auth-modal-provider";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Profe A+ — Tu Asistente Pedagógico",
  description:
    "Plataforma de IA que ayuda a profesores chilenos a generar informes, evaluar con rúbricas y comunicar a apoderados en su propio estilo de redacción.",
  keywords: ["profesor", "IA", "informes", "evaluación", "Chile", "educación"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-CL" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`} suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <AuthModalProvider>
            <div className="absolute top-4 right-4 z-50">
              <ModeToggle />
            </div>
            {children}
            <Toaster
              position="top-right"
              richColors
              closeButton
              toastOptions={{
                duration: 4000,
              }}
            />
          </AuthModalProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

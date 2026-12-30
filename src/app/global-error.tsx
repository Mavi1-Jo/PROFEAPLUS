"use client";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="es-CL">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <div role="alert" style={{ maxWidth: 480, margin: "0 auto", padding: "96px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>Profe A+ no pudo cargar</h1>
          <p style={{ color: "#555", marginBottom: 24 }}>
            Tuvimos un problema al abrir la aplicación. Tu trabajo guardado no se ha perdido. Intenta de nuevo en unos segundos.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}

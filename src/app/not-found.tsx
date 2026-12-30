import { ErrorScreen } from "@/components/errors/error-screen";

export default function NotFound() {
  return (
    <ErrorScreen
      title="No encontramos esta página"
      description="Es posible que el enlace esté incompleto o que ya no exista. Vuelve al inicio para seguir trabajando."
    />
  );
}

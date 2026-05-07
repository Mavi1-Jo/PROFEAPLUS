import Link from "next/link";
import { Download } from "lucide-react";

interface DownloadDocxButtonProps {
  href: string;
  label?: string;
}

export function DownloadDocxButton({
  href,
  label = "Descargar DOCX",
}: DownloadDocxButtonProps) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 h-8 text-xs font-medium text-foreground hover:bg-accent transition-colors"
    >
      <Download className="w-3.5 h-3.5" />
      {label}
    </Link>
  );
}

import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  href?: string;
  className?: string;
  imageClassName?: string;
  priority?: boolean;
};

export function BrandLogo({
  href = "/app",
  className,
  imageClassName,
  priority = false,
}: BrandLogoProps) {
  const content = (
    <span className={cn("flex items-center", className)}>
      <Image
        src="/brand/profe-a-logo-light.png"
        alt="Profe A+"
        width={300}
        height={100}
        priority={priority}
        className={cn(
          "block h-auto w-auto max-h-16 max-w-[240px] object-contain dark:hidden",
          imageClassName
        )}
      />
      <Image
        src="/brand/profe-a-logo-dark.png"
        alt="Profe A+"
        width={300}
        height={100}
        priority={priority}
        className={cn(
          "hidden h-auto w-auto max-h-16 max-w-[240px] object-contain dark:block",
          imageClassName
        )}
      />
      <span className="sr-only">Profe A+</span>
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} aria-label="Ir al inicio de Profe A+">
      {content}
    </Link>
  );
}

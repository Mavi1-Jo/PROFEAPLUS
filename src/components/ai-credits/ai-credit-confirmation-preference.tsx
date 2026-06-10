"use client";

import { cn } from "@/lib/utils";

interface AiCreditConfirmationPreferenceProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export function AiCreditConfirmationPreference({
  checked,
  onChange,
  className,
}: AiCreditConfirmationPreferenceProps) {
  // Preferencia visible oculta por migración PROFEA+ 16.2
  return null;
}

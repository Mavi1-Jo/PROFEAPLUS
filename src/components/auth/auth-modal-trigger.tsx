"use client";

import { useAuthModal } from "./auth-modal-provider";

interface AuthModalTriggerProps {
  mode: "login" | "signup";
  children: React.ReactNode;
  className?: string;
}

export function AuthModalTrigger({ mode, children, className }: AuthModalTriggerProps) {
  const { openModal } = useAuthModal();

  return (
    <button
      type="button"
      className={className}
      onClick={() => openModal(mode)}
    >
      {children}
    </button>
  );
}

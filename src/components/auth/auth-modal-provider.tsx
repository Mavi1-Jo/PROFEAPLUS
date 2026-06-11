"use client";

import React, { createContext, useContext, useState, ReactNode, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthModal } from "./auth-modal";

type AuthModalMode = "login" | "signup";

interface AuthModalContextType {
  isOpen: boolean;
  mode: AuthModalMode;
  openModal: (mode?: AuthModalMode) => void;
  closeModal: () => void;
  setMode: (mode: AuthModalMode) => void;
}

const AuthModalContext = createContext<AuthModalContextType | undefined>(undefined);

function AuthModalUrlListener() {
  const searchParams = useSearchParams();
  const { openModal } = useAuthModal();

  useEffect(() => {
    if (searchParams.get("login") === "1") {
      openModal("login");
      // Quitar el parámetro de la URL sin recargar la página
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("login");
      window.history.replaceState({}, "", newUrl.toString());
    }
  }, [searchParams, openModal]);

  return null;
}

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AuthModalMode>("login");

  const openModal = (initialMode: AuthModalMode = "login") => {
    setMode(initialMode);
    setIsOpen(true);
  };

  const closeModal = () => {
    setIsOpen(false);
  };

  return (
    <AuthModalContext.Provider value={{ isOpen, mode, openModal, closeModal, setMode }}>
      {children}
      <AuthModal />
      <Suspense fallback={null}>
        <AuthModalUrlListener />
      </Suspense>
    </AuthModalContext.Provider>
  );
}

export function useAuthModal() {
  const context = useContext(AuthModalContext);
  if (!context) {
    throw new Error("useAuthModal must be used within an AuthModalProvider");
  }
  return context;
}

"use client";

import { LogOut } from "lucide-react";
import { signout } from "@/app/actions/auth";

export function LogoutButton() {
  return (
    <button
      onClick={() => signout()}
      className="flex items-center gap-3 px-3 py-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground rounded-md transition-colors w-full text-left"
    >
      <LogOut className="w-5 h-5" />
      <span className="font-medium">Cerrar Sesión</span>
    </button>
  );
}

export function MobileLogoutButton() {
  return (
    <button
      onClick={() => signout()}
      className="p-2 text-muted-foreground hover:text-foreground transition-colors"
    >
      <LogOut className="w-5 h-5" />
      <span className="sr-only">Cerrar Sesión</span>
    </button>
  );
}

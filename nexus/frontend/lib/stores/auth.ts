import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/lib/api/client";

interface AuthState {
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      setAuth: (user, token) => {
        if (typeof window !== "undefined") {
          localStorage.setItem("nexus_token", token);
        }
        set({ user, token });
      },
      logout: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("nexus_token");
        }
        set({ user: null, token: null });
      },
    }),
    { name: "nexus-auth" }
  )
);

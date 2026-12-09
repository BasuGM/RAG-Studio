"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaultQuery, type QuerySettings } from "@/lib/contracts";

export type Theme = "light" | "dark" | "system";
type Preferences = {
  theme: Theme;
  query: QuerySettings;
  setTheme: (theme: Theme) => void;
  setQuery: (query: Partial<QuerySettings>) => void;
};

export const preferences = create<Preferences>()(persist((set) => ({
  theme: "dark",
  query: defaultQuery,
  setTheme: (theme) => set({ theme }),
  setQuery: (query) => set((state) => ({ query: { ...state.query, ...query } })),
}), { name: "rag-studio-preferences", skipHydration: true }));

import { create } from "zustand";

const collapsedKey = "mu-auth:nav-collapsed";

type UiState = {
  navigationOpen: boolean;
  navigationCollapsed: boolean;
  setNavigationOpen: (open: boolean) => void;
  setNavigationCollapsed: (collapsed: boolean) => void;
  toggleNavigationCollapsed: () => void;
};

function rememberCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(collapsedKey, collapsed ? "true" : "false");
  } catch {
    // Storage can be unavailable. The choice still applies for this view.
  }
}

export const useUiStore = create<UiState>((set, get) => ({
  navigationOpen: false,
  navigationCollapsed: false,
  setNavigationOpen: (navigationOpen) => set({ navigationOpen }),
  setNavigationCollapsed: (navigationCollapsed) => {
    set({ navigationCollapsed });
    if (typeof window !== "undefined") {
      rememberCollapsed(navigationCollapsed);
    }
  },
  toggleNavigationCollapsed: () => {
    const navigationCollapsed = !get().navigationCollapsed;
    set({ navigationCollapsed });
    if (typeof window !== "undefined") {
      rememberCollapsed(navigationCollapsed);
    }
  },
}));

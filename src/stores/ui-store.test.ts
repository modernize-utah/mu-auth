import { useUiStore } from "@/stores/ui-store";

describe("ui store", () => {
  it("tracks mobile navigation without touching tenant data", () => {
    useUiStore.getState().setNavigationOpen(true);
    expect(useUiStore.getState().navigationOpen).toBe(true);
    useUiStore.getState().setNavigationOpen(false);
  });
});

import { RELOAD_GUARD_MS, handlePreloadError } from "./preloadReload";

const preloadError = () => new Event("vite:preloadError", { cancelable: true });

describe("handlePreloadError", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("reloads once and swallows the error", () => {
    const reload = vi.fn();
    const event = preloadError();
    handlePreloadError(event, reload, 1_000_000);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("does not reload again within the guard window", () => {
    const reload = vi.fn();
    handlePreloadError(preloadError(), reload, 1_000_000);
    const second = preloadError();
    handlePreloadError(second, reload, 1_000_000 + RELOAD_GUARD_MS - 1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
  });

  it("reloads again after the guard window, e.g. for a later deploy", () => {
    const reload = vi.fn();
    handlePreloadError(preloadError(), reload, 1_000_000);
    handlePreloadError(preloadError(), reload, 1_000_000 + RELOAD_GUARD_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload when storage is unavailable", () => {
    const reload = vi.fn();
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const event = preloadError();
    handlePreloadError(event, reload, 1_000_000);
    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    getItem.mockRestore();
  });
});

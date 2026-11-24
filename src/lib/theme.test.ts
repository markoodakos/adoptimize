import { THEME_KEY, isDarkTheme, setTheme } from "./theme";

describe("theme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("reads dark mode from the class on <html>", () => {
    expect(isDarkTheme()).toBe(false);
    document.documentElement.classList.add("dark");
    expect(isDarkTheme()).toBe(true);
  });

  it("applies and stores a light choice", () => {
    document.documentElement.classList.add("dark");
    setTheme("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
  });

  it("applies and stores a dark choice", () => {
    setTheme("dark");
    expect(isDarkTheme()).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
  });
});

// Theme lives as the "dark" class on <html>. The app is dark unless the visitor chose light;
// the inline script in index.html applies the same rule before first paint.
export const THEME_KEY = "adoptimize-theme";

export type Theme = "dark" | "light";

export const isDarkTheme = (): boolean => document.documentElement.classList.contains("dark");

export const setTheme = (theme: Theme): void => {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
};

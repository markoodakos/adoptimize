import { fireEvent, render, screen } from "@testing-library/react";
import TopBar from "./TopBar";
import { THEME_KEY } from "@/lib/theme";

describe("TopBar theme toggle", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("follows the dark class even when no choice is stored", () => {
    document.documentElement.classList.add("dark");
    render(<TopBar onMenuClick={() => {}} />);
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
  });

  it("switches to light and stores the choice", () => {
    document.documentElement.classList.add("dark");
    render(<TopBar onMenuClick={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));

    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeTruthy();
  });
});

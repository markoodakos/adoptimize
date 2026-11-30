import { render, screen } from "@testing-library/react";
import TopBar from "./TopBar";

describe("TopBar", () => {
  it("has no theme toggle", () => {
    render(<TopBar onMenuClick={() => {}} />);
    expect(screen.queryByRole("button", { name: /light mode|dark mode|theme/i })).toBeNull();
  });
});

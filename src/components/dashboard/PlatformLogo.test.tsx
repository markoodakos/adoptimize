import { render, screen } from "@testing-library/react";
import PlatformLogo from "./PlatformLogo";

describe("PlatformLogo", () => {
  it.each(["Facebook", "Instagram", "YouTube"] as const)("labels the %s logo", (platform) => {
    render(<PlatformLogo platform={platform} />);
    const logo = screen.getByRole("img", { name: platform });
    expect(logo.getAttribute("width")).toBe("14");
  });

  it("gives each Instagram logo its own gradient id", () => {
    const { container } = render(
      <>
        <PlatformLogo platform="Instagram" />
        <PlatformLogo platform="Instagram" />
      </>,
    );
    const ids = Array.from(container.querySelectorAll("radialGradient")).map((g) => g.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => !id.includes(":"))).toBe(true);
  });
});

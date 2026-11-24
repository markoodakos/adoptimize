import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import Footer from "./Footer";

// Use Vitest's injected globals. Importing from "vitest" evaluates a second copy in this setup.

const renderFooter = () =>
  render(
    <MemoryRouter>
      <Footer onContactClick={() => {}} />
    </MemoryRouter>,
  );

describe("Footer", () => {
  it("links Privacy to /privacy in the same tab", () => {
    renderFooter();
    const link = screen.getByRole("link", { name: "Privacy" });
    expect(link.getAttribute("href")).toBe("/privacy");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("has no Terms or Blog link", () => {
    renderFooter();
    expect(screen.queryByText(/terms/i)).toBeNull();
    expect(screen.queryByText(/blog/i)).toBeNull();
  });
});

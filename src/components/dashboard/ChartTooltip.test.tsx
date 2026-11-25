import { render, screen } from "@testing-library/react";
import ChartTooltip from "./ChartTooltip";

describe("ChartTooltip", () => {
  it("renders nothing when inactive", () => {
    const { container } = render(<ChartTooltip active={false} payload={[{ name: "Facebook", value: 1 }]} />);
    expect(container.firstChild).toBeNull();
  });

  it("shows the label and each formatted value", () => {
    render(
      <ChartTooltip
        active
        label="Week 1"
        payload={[
          { name: "Facebook", value: 4.2, color: "red" },
          { name: "YouTube", value: 2.1, color: "blue" },
        ]}
        formatValue={(v) => `${v}%`}
      />,
    );
    expect(screen.getByText("Week 1")).toBeTruthy();
    expect(screen.getByText("Facebook: 4.2%")).toBeTruthy();
    expect(screen.getByText("YouTube: 2.1%")).toBeTruthy();
  });
});

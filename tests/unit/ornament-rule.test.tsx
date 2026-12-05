import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { OrnamentRule } from "@/components/OrnamentRule";

afterEach(cleanup);

describe("OrnamentRule", () => {
  it("is a decorative divider with the ram's-horn svg in currentColor", () => {
    const { container } = render(<OrnamentRule className="text-gold" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.getAttribute("role")).toBe("presentation");
    expect(root.className).toContain("text-gold");
    const svg = root.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg!.querySelector("[stroke='currentColor'], [fill='currentColor']")).not.toBeNull();
  });
});

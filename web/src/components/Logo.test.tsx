import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./Logo";

describe("Logo", () => {
  it("renders the brev.ly wordmark", () => {
    render(<Logo />);
    expect(screen.getByText("brev.ly")).toBeInTheDocument();
  });

  it("renders the logo icon with an accessible name", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: /brev\.ly/i })).toBeInTheDocument();
  });
});

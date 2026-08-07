import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  it("renders the brev.ly brand", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { level: 1, name: "brev.ly" })
    ).toBeInTheDocument();
  });
});

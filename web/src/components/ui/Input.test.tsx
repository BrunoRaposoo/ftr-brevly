import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./Input";

describe("Input", () => {
  it("renders label and input", () => {
    render(<Input label="URL original" />);
    expect(screen.getByLabelText(/URL original/i)).toBeInTheDocument();
  });

  it("shows error message and error styling", () => {
    render(<Input label="URL original" error="URL inválida" />);
    expect(screen.getByText(/URL inválida/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox").className).toContain("border-error");
  });

  it("applies error color to label instead of muted", () => {
    render(<Input label="URL original" error="URL inválida" />);
    const label = screen.getByLabelText(/URL original/i).parentElement?.querySelector("label");
    expect(label?.className).toContain("text-error");
    expect(label?.className).not.toContain("text-foreground-muted");
  });

  it("passes placeholder", () => {
    render(<Input label="URL" placeholder="Cole sua URL aqui" />);
    expect(screen.getByPlaceholderText(/cole sua url aqui/i)).toBeInTheDocument();
  });
});

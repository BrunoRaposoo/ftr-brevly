import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

const baseProps = {
  open: true,
  title: "Excluir link",
  message: "Deseja excluir http://localhost:5173/abc123?",
  confirmLabel: "Excluir",
  cancelLabel: "Cancelar",
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
};

describe("ConfirmDialog", () => {
  it("renders title, message and action buttons", () => {
    render(<ConfirmDialog {...baseProps} />);
    expect(screen.getByRole("heading", { name: /excluir link/i })).toBeInTheDocument();
    expect(screen.getByText("Deseja excluir http://localhost:5173/abc123?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cancelar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^excluir$/i })).toBeInTheDocument();
  });

  it("calls onCancel and not onConfirm when cancelling", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...baseProps} onConfirm={onConfirm} onCancel={onCancel} />);
    await user.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm when confirming", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<ConfirmDialog {...baseProps} onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: /^excluir$/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons and shows a spinner while loading", () => {
    render(<ConfirmDialog {...baseProps} isLoading />);
    expect(screen.getByRole("button", { name: /cancelar/i })).toBeDisabled();
    const btn = screen.getByRole("button", { name: /^excluir$/i });
    expect(btn).toBeDisabled();
    expect(btn.querySelector(".animate-spin")).not.toBeNull();
  });

  it("does not dismiss the dialog while loading", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...baseProps} isLoading onCancel={onCancel} />);
    await user.keyboard("{Escape}");
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("shows the error message", () => {
    render(<ConfirmDialog {...baseProps} error="Falha ao excluir link" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falha ao excluir link");
  });
});

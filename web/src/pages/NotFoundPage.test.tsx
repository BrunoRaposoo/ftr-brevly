import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { NotFoundPage } from "./NotFoundPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/abc"]}>
      <Routes>
        <Route path="/" element={<div>HOME_MARKER</div>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("NotFoundPage", () => {
  it("renders the heading and the back home button", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: /página não encontrada/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /voltar ao início/i })).toBeInTheDocument();
  });

  it("renders the 404 illustration image", () => {
    renderPage();
    expect(screen.getByRole("img", { name: /ilustração 404/i })).toBeInTheDocument();
  });

  it("navigates to the home page when clicking the button", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /voltar ao início/i }));
    expect(await screen.findByText("HOME_MARKER")).toBeInTheDocument();
  });
});

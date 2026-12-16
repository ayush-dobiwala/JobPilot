import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LandingPage } from "@/app/landing/LandingPage";

describe("LandingPage", () => {
  it("renders the product pitch and auth CTAs", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: /track every job application on one board/i }),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: /^create free account$/i })) {
      expect(link).toHaveAttribute("href", "/sign-up");
    }
    expect(
      screen.getByRole("heading", { name: /drag a card to another column/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^sign in$/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^about$/i }).length).toBeGreaterThan(0);
  });
});

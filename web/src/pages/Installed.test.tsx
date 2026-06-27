import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Package } from "@brewbar/shared";

const fd: Package = {
  id: "fd",
  provider: "brew",
  kind: "formula",
  displayName: "fd",
  tap: "homebrew/core",
  desc: "fast find",
  homepage: "https://github.com/sharkdp/fd",
  installedVersion: "10.2.0",
  latestVersion: "10.2.0",
  outdated: false,
  pinned: false,
  deprecated: false,
  disabled: false,
  installedOnRequest: true,
  isDependencyOnly: false,
  installTime: 1777874000,
  caveats: null,
};

vi.mock("@/lib/api.ts", () => ({
  api: {
    packages: vi.fn(async () => [fd]),
    providers: vi.fn(async () => []),
    pmPackages: vi.fn(async () => []),
  },
}));

import { Installed } from "./Installed.tsx";

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Installed page", () => {
  beforeEach(() => vi.clearAllMocks());

  test("renders package count and a package row", async () => {
    renderWithClient(<Installed />);
    expect(await screen.findByText("1 packages")).toBeInTheDocument();
    expect(await screen.findByText("fd")).toBeInTheDocument();
    expect(screen.getByText("10.2.0")).toBeInTheDocument();
  });
});

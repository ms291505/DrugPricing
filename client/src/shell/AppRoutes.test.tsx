// @vitest-environment jsdom
import { useEffect } from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlobalModalContextProvider } from "../Context/GlobalModalContext";
import { loadFdaTabState, loadLastSearchSource, saveLastSearchSource } from "../library/persist";
import { createSearchHarness } from "../test/searchHarness";
import { settle } from "../test/searchPageApp";
import { answer, SOURCES } from "../test/searchReaders";
import { darkTheme } from "../theme";
import AppRoutes from "./AppRoutes";

/*
 * Where each address leads, and which pages are mounted there. jsdom has no layout, so scrolling
 * and whether a hidden page takes up room are checked in the browser.
 */

// A stand-in for the grid, which needs a layout jsdom doesn't have.
vi.mock("../Components/ResultTables/ResultTable", () => ({
  default: ({ rows }: { rows: object[] }) => <p>table: {rows.length} rows</p>,
}));

let navigate: NavigateFunction;

function Address() {
  const { pathname } = useLocation();
  const current = useNavigate();
  useEffect(() => { navigate = current; }, [current]);
  return <p data-testid="address">{pathname}</p>;
}

/** Opens the app at the last of these addresses, with the others behind it in the history. */
function openApp(...addresses: string[]) {
  const harness = createSearchHarness();
  harness.render(
    <MemoryRouter initialEntries={addresses}>
      <ThemeProvider theme={darkTheme}>
        <GlobalModalContextProvider>
          <Address />
          <AppRoutes />
        </GlobalModalContextProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  return harness;
}

const address = () => screen.getByTestId("address").textContent;
const goTo = (to: string) => act(async () => { await navigate(to); });
const goBack = () => act(async () => { await navigate(-1); });

const form = (source: "FDA" | "NADAC") => screen.queryByRole("form", { name: `${source} search` });
const field = (source: "FDA" | "NADAC", label: string) =>
  within(form(source)!).getByLabelText<HTMLInputElement>(label, { selector: "input" });
/** A button of the workspace, which is there only while the workspace is mounted. */
const workspaceButton = () => screen.queryByRole("button", { name: "Clear workspace" });

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() { } unobserve() { } disconnect() { } });
  vi.spyOn(window, "scrollTo").mockImplementation(() => { });
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

describe("addresses", () => {
  it.each([
    ["/", "/welcome"],
    ["/nowhere", "/welcome"],
    ["/search/xyz", "/welcome"],
    ["/search", "/search/fda"],
    ["/fda-search", "/search/fda"],
    ["/nadac-search", "/search/nadac"],
    ["/help/a/b", "/help"],
  ])("sends %s to %s, replacing it in the history", async (from, to) => {
    openApp("/about", from);
    await waitFor(() => expect(address()).toBe(to));
    await goBack();
    expect(address()).toBe("/about");
  });

  it("opens the remembered source on its first visit", async () => {
    saveLastSearchSource("nadac");
    openApp("/welcome");
    expect(form("NADAC")).toBeNull();
    await goTo("/search");
    expect(address()).toBe("/search/nadac");
    expect(form("NADAC")).not.toBeNull();
    expect(form("FDA")).toBeNull();
  });

  it("sends /search to the source visited last", async () => {
    openApp("/search/fda");
    await goTo("/search/nadac");
    await goTo("/welcome");
    expect(loadLastSearchSource()).toBe("nadac");
    await goTo("/search");
    expect(address()).toBe("/search/nadac");
  });
});

describe("pages that stay mounted", () => {
  it("leaves the workspace alone on a direct Help visit, then keeps it", async () => {
    // A tab the workspace doesn't list is deleted when the workspace mounts.
    SOURCES[0].saveTab("unlisted", "some drug");
    openApp("/help");
    await settle();
    expect(workspaceButton()).toBeNull();
    expect(loadFdaTabState("unlisted")).not.toBeNull();

    await goTo("/welcome");
    const button = workspaceButton();
    expect(button).not.toBeNull();
    expect(loadFdaTabState("unlisted")).toBeNull();

    await goTo("/help");
    expect(workspaceButton()).toBe(button);
  });

  it("keeps each source and its draft across other pages, and mounts neither before its visit", async () => {
    openApp("/welcome");
    expect(form("FDA")).toBeNull();
    await goTo("/search/fda");
    expect(form("NADAC")).toBeNull();
    fireEvent.change(field("FDA", "Brand name"), { target: { value: "fda draft" } });
    await goTo("/search/nadac");
    fireEvent.change(field("NADAC", "Description"), { target: { value: "nadac draft" } });

    const [fda, nadac] = [form("FDA"), form("NADAC")];
    for (const path of ["/workspace", "/help", "/about", "/search/fda", "/search/nadac"]) await goTo(path);
    expect(form("FDA")).toBe(fda);
    expect(form("NADAC")).toBe(nadac);
    expect(field("FDA", "Brand name").value).toBe("fda draft");
    expect(field("NADAC", "Description").value).toBe("nadac draft");
  });

  it("hands empty FDA results to NADAC each time, and leaves the draft alone otherwise", async () => {
    const harness = openApp("/search/fda");
    await settle();
    fireEvent.change(field("FDA", "Brand name"), { target: { value: "first drug" } });
    fireEvent.click(within(form("FDA")!).getByRole("button", { name: "Search" }));
    await waitFor(() => expect(harness.posts.fda).toHaveLength(1));
    answer(harness, "fda", 0, []);

    fireEvent.click(await screen.findByRole("button", { name: "Search NADAC" }));
    await waitFor(() => expect(harness.posts.nadac).toHaveLength(1));
    expect(address()).toBe("/search/nadac");
    expect(harness.posts.nadac[0].body.ndcDescription).toBe("first drug");
    expect(field("NADAC", "Description").value).toBe("first drug");

    fireEvent.change(field("NADAC", "Description"), { target: { value: "another draft" } });
    await goTo("/search/fda");
    await goTo("/search/nadac");
    expect(field("NADAC", "Description").value).toBe("another draft");

    await goTo("/search/fda");
    fireEvent.click(screen.getByRole("button", { name: "Search NADAC" }));
    await waitFor(() => expect(field("NADAC", "Description").value).toBe("first drug"));
    expect(address()).toBe("/search/nadac");
  });
});

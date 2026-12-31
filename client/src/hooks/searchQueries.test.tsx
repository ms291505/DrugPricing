// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@mui/material/styles";
import { act, screen, waitFor } from "@testing-library/react";
import TabInstance from "../Components/Workspace/TabInstance";
import { usePageVisible } from "../Context/pageVisibility";
import type { WorkspaceTab } from "../library/tabType";
import type { SearchSource } from "../library/types";
import { createSearchHarness, type ResponseRow } from "../test/searchHarness";
import { answer, press, reader, SOURCES } from "../test/searchReaders";
import { darkTheme } from "../theme";

/*
 * Which loads each search sends and which it answers from the query cache. The rule itself
 * (`nextLoad`) is tested in `searchCriteria.test.ts`; here it runs against the real cache.
 */

// `TabInstance` gets the real tab providers with a reader in place of each page and its grids.
vi.mock("../library/tabTypeRegistry", async () => {
  // The mock runs before this file's imports, so it loads the readers itself.
  const readers = await import("../test/searchReaders");
  return {
    tabTypeRegistry: Object.fromEntries(readers.SOURCES.map(({ source, TabProvider, Reader }) => [source, {
      Provider: TabProvider,
      Content: () => (
        <>
          <PageState />
          <Reader />
        </>
      ),
    }])),
  };
});

function PageState() {
  return <p>page: {usePageVisible() ? "shown" : "hidden"}</p>;
}

/** The first and last dates one POST asked for. FDA's are widened after the key is built. */
const sentDates = ({ posts }: ReturnType<typeof createSearchHarness>, source: SearchSource, index: number) => {
  if (source === "nadac") return [posts.nadac[index].body.minDate, posts.nadac[index].body.maxDate];
  return [posts.fda[index].body.priceAsOfDateStart, posts.fda[index].body.priceAsOfDateEnd];
};

const BROAD_DATES = { nadac: ["2025-12-16", "2026-12-16"], fda: ["2025-12-10", "2026-12-22"] };
const NARROW_DATES = { nadac: ["2026-09-16", "2026-12-16"], fda: ["2026-09-10", "2026-12-22"] };

/** Lets a request that shouldn't be sent show up before its count is checked. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve)));

afterEach(() => localStorage.clear());

describe.each(SOURCES)("$source search requests", ({ source, ndcs, Provider, TabProvider, Reader, saveTab }) => {
  /** One row in the last 3 months, and one only the default 12 months hold. */
  const rows: ResponseRow[] = [ndcs[0], { ndc: ndcs[1], asOfDate: "2026-03-04" }];

  it("sends a narrowing made while the load is pending only once the server refuses the load", async () => {
    const harness = createSearchHarness();
    harness.render(<Provider><Reader /></Provider>);
    await reader().findByText("startup: success");
    press("Search");
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    expect(sentDates(harness, source, 0)).toEqual(BROAD_DATES[source]);

    press("Last 3 months");
    expect(reader().getByText("shown dates: 2026-09-16 to 2026-12-16")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(1);

    harness.posts[source][0].refuse();
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    expect(sentDates(harness, source, 1)).toEqual(NARROW_DATES[source]);

    answer(harness, source, 1, rows.slice(0, 1));
    await reader().findByText("shown rows: 1");
    expect(reader().getByText("shown dates: 2026-09-16 to 2026-12-16")).toBeTruthy();
    expect(reader().getByText("refused: no")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(2);
  });

  it("narrows a loaded result without a request", async () => {
    const harness = createSearchHarness();
    harness.render(<Provider><Reader /></Provider>);
    await reader().findByText("startup: success");
    press("Search");
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, rows);
    await reader().findByText("shown rows: 2");
    expect(reader().getByText("shown dates: 2025-12-16 to 2026-12-16")).toBeTruthy();

    press("Last 3 months");
    expect(reader().getByText("shown rows: 1")).toBeTruthy();
    expect(reader().getByText("shown dates: 2026-09-16 to 2026-12-16")).toBeTruthy();
    // The response itself is the same one.
    expect(reader().getByText("rows: 2")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("shares one request between two providers of the same search, and not their selection", async () => {
    const harness = createSearchHarness();
    harness.render(
      <>
        <Provider><Reader name="left" drug="atorvastatin" /></Provider>
        <Provider><Reader name="right" drug="atorvastatin" /></Provider>
      </>,
    );
    await reader("left").findByText("startup: success");
    press("Search", "left");
    press("Search", "right");
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, rows);
    await reader("left").findByText("rows: 2");
    await reader("right").findByText("rows: 2");

    press("Select", "left");
    expect(reader("left").getByText("selected: left row")).toBeTruthy();
    expect(reader("right").getByText("selected: none")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("holds a restored search until it's enabled, and doesn't fetch a fresh one again when re-enabled", async () => {
    saveTab("restored", "atorvastatin");
    const harness = createSearchHarness();
    const tab = (active: boolean) => <TabProvider tabId="restored" active={active}><Reader /></TabProvider>;
    const { rerender } = harness.render(tab(false));
    await reader().findByText("startup: success");
    expect(reader().getByText("term: atorvastatin")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(0);

    rerender(tab(true));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, rows);
    await reader().findByText("rows: 2");

    rerender(tab(false));
    await settle();
    rerender(tab(true));
    await settle();
    expect(reader().getByText("rows: 2")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("runs a restored tab's search when the tab is first shown, and not again after hiding and showing it", async () => {
    saveTab("restored", "atorvastatin");
    const harness = createSearchHarness();
    const workspaceTab: WorkspaceTab = { id: "restored", type: source, title: "Restored" };
    const tab = (shown: boolean) => (
      <ThemeProvider theme={darkTheme}>
        <TabInstance workspaceTab={workspaceTab} visible={shown} onScreen={shown} />
      </ThemeProvider>
    );
    const { rerender } = harness.render(tab(false));
    await reader().findByText("startup: success");
    await settle();
    expect(screen.getByText("page: hidden")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);

    rerender(tab(true));
    expect(screen.getByText("page: shown")).toBeTruthy();
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, rows);
    await reader().findByText("rows: 2");

    rerender(tab(false));
    await settle();
    expect(screen.getByText("page: hidden")).toBeTruthy();
    rerender(tab(true));
    await settle();
    expect(screen.getByText("page: shown")).toBeTruthy();
    expect(reader().getByText("rows: 2")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(1);
  });
});

// @vitest-environment jsdom
import { Profiler, type ReactNode } from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePinnedItems } from "../Context/pinnedItemsContexts";
import { TryNadacContext } from "../Context/searchNavigation";
import { useTabInstanceContext } from "../Context/TabInstanceContext";
import { GlobalModalContextProvider } from "../Context/GlobalModalContext";
import { WorkspaceContextProvider } from "../Context/WorkspaceContext";
import useFdaSearchPage, { type FdaStandaloneActionProps } from "../hooks/useFdaSearchPage";
import useNadacSearchPage, { type NadacStandaloneActionProps } from "../hooks/useNadacSearchPage";
import { toDateInput } from "../library/dates";
import { formatItemSource } from "../library/explorerItems";
import { saveWorkspace } from "../library/persist";
import type { FdaProductDetail, NadacPrice, SearchSource } from "../library/types";
import { createSearchHarness } from "../test/searchHarness";
import { answer, reader, SOURCES } from "../test/searchReaders";
import { darkTheme } from "../theme";
import FdaSearch from "./FdaSearch";
import FdaResults from "./FdaSearch/FdaResults";
import NadacSearch from "./NadacSearch";
import NadacResults from "./NadacSearch/NadacResults";
import Workspace from "./Workspace";

/*
 * The search pages with their real providers, hooks, panels and results: each page's rows, status,
 * actions and charts belong to the one search its page hook read. The grids and charts are
 * stand-ins that print their inputs, since jsdom has no layout.
 */

type TableProps = {
  loading: boolean,
  selection: { ids: ReadonlySet<unknown> },
  onSelectionChange: (selection: { type: "include", ids: Set<string> }) => void,
};

vi.mock("./ResultTables", () => {
  const Table = ({ ids, loading, selection, onSelectionChange }: TableProps & { ids: string[] }) => (
    <div>
      <p>rows: {ids.join(", ") || "none"}</p>
      <p>table: {loading ? "loading" : "settled"}</p>
      <p>selected: {[...selection.ids].join(", ") || "none"}</p>
      <button onClick={() => onSelectionChange({ type: "include", ids: new Set(ids.slice(0, 1)) })}>Select first row</button>
    </div>
  );
  return {
    FdaPackageResultTable: ({ products, ...props }: TableProps & { products: FdaProductDetail[] }) => (
      <Table ids={products.flatMap(product => product.fdaPackageDetails.map(pack => pack.ndcPackageCode))} {...props} />
    ),
    FdaProductResultTable: ({ products, ...props }: TableProps & { products: FdaProductDetail[] }) => (
      <Table ids={products.map(product => product.productNdc)} {...props} />
    ),
    NadacResultTable: ({ nadacPrices, ...props }: TableProps & { nadacPrices: NadacPrice[] }) => (
      <Table ids={[...new Set(nadacPrices.map(price => price.ndc))]} {...props} />
    ),
  };
});

vi.mock("./Charts/LineViz", () => ({
  default: ({ nadacPrices, colors }: { nadacPrices: NadacPrice[], colors: Map<string, string> }) => (
    <p>line of: {nadacPrices.map(price => `${price.ndc}${colors.has(price.ndc) ? "" : " without a color"}`).join(", ")}</p>
  ),
}));

/** The tabs whose page rendered or updated since the list was last emptied. */
const renderedTabs: string[] = [];

vi.mock("../library/tabTypeRegistry", async importActual => {
  const { tabTypeRegistry } = await importActual<typeof import("../library/tabTypeRegistry")>();
  const recorded = (type: SearchSource) => {
    const { Provider, Content } = tabTypeRegistry[type];
    return {
      Provider,
      Content: function RecordedContent() {
        const { id } = useTabInstanceContext();
        return (
          <section aria-label={id}>
            <Profiler id={id} onRender={tabId => renderedTabs.push(tabId)}><Content panelLayout="compact" /></Profiler>
          </section>
        );
      },
    };
  };
  return { tabTypeRegistry: { ...tabTypeRegistry, fda: recorded("fda"), nadac: recorded("nadac") } };
});

const page = (name: string) => within(screen.getByRole("region", { name }));
const click = (name: string, button: string | RegExp) => fireEvent.click(page(name).getByRole("button", { name: button }));
const searchButton = (name: string) => page(name).getByRole<HTMLButtonElement>("button", { name: "Search" });

function Pins() {
  return usePinnedItems().map(item => <p key={item.id}>pin: {formatItemSource(item.source)}</p>);
}

/** The NADAC handoff's line, from its first words: the copy after them may change. */
const HANDOFF = /^No FDA matches found/;

/** The page hook above `Between`, which adds a second provider, and the results under it. */
type SplitPageProps = { Between: (props: { children: ReactNode }) => ReactNode };

function SplitFdaPage({ Between }: SplitPageProps) {
  const { results } = useFdaSearchPage();
  return <Between><FdaResults results={results} /></Between>;
}

function SplitNadacPage({ Between }: SplitPageProps) {
  const { results } = useNadacSearchPage();
  return <Between><NadacResults results={results} /></Between>;
}

const PAGES = {
  fda: {
    Page: FdaSearch,
    field: "Brand name",
    StatusPage: () => <FdaSearch StandaloneAction={ActionStatus} />,
    SplitPage: SplitFdaPage,
    /** A package row's id, for a response row's NDC. */
    rowId: (ndc: string) => `${ndc}-01`,
  },
  nadac: {
    Page: NadacSearch,
    field: "Description",
    StatusPage: () => <NadacSearch StandaloneAction={ActionStatus} />,
    SplitPage: SplitNadacPage,
    rowId: (ndc: string) => ndc,
  },
};

function ActionStatus({ status, dates }: FdaStandaloneActionProps | NadacStandaloneActionProps) {
  const text = (time: number | null | undefined) => typeof time === "number" ? toDateInput(time) : "none";
  return <p>action: {status}, {text(dates?.start)} to {text(dates?.end)}</p>;
}

const inApp = (children: ReactNode) => (
  <MemoryRouter>
    <ThemeProvider theme={darkTheme}>
      <GlobalModalContextProvider>
        <WorkspaceContextProvider>{children}</WorkspaceContextProvider>
      </GlobalModalContextProvider>
    </ThemeProvider>
  </MemoryRouter>
);

/**
 * Saves a workspace of this source's tabs, each with a search for "<id> drug" and the first one
 * shown. A tab saved outside the workspace would be pruned when it loads.
 */
function saveTabs({ source, saveTab }: typeof SOURCES[number], ...ids: string[]) {
  for (const id of ids) saveTab(id, `${id} drug`);
  saveWorkspace({ tabs: ids.map(id => ({ id, type: source, title: `Tab ${id}` })), layoutMode: "single", paneAssignment: ids.slice(0, 1) });
}

/** Lets a request or render that shouldn't happen show up before it's checked. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve)));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() { } unobserve() { } disconnect() { } });
});
afterEach(() => localStorage.clear());

describe.each(SOURCES)("the $source search page", sourceCase => {
  const { source, ndcs, TabProvider, Reader } = sourceCase;
  const { Page, StatusPage, SplitPage, field, rowId } = PAGES[source];
  const [first, second] = ndcs;

  it("keeps its results on the search its page hook read, whatever provider is nearer", async () => {
    saveTabs(sourceCase, "outer", "inner");
    const harness = createSearchHarness();
    const Between = ({ children }: { children: ReactNode }) => (
      <TabProvider tabId="inner">
        <Reader name="inner" />
        <section aria-label="page">{children}<Pins /></section>
      </TabProvider>
    );
    harness.render(inApp(<TabProvider tabId="outer"><SplitPage Between={Between} /></TabProvider>));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    const bodies = harness.posts[source].map(post => JSON.stringify(post.body));
    const inner = bodies.findIndex(body => body.includes("inner drug"));

    // The nearer search settles first, and changes nothing here.
    answer(harness, source, inner, [second]);
    await reader("inner").findByText("rows: 1");
    expect(page("page").getByText("table: loading")).toBeTruthy();
    expect(page("page").getByRole("heading", { name: "Results: “outer drug”" })).toBeTruthy();

    answer(harness, source, 1 - inner, [first]);
    await page("page").findByText(`rows: ${rowId(first)}`);
    expect(page("page").getByText("table: settled")).toBeTruthy();

    click("page", "Select first row");
    expect(page("page").getByText(`selected: ${rowId(first)}`)).toBeTruthy();
    expect(reader("inner").getByText("selected: none")).toBeTruthy();

    click("page", "Line chart of 1 selected");
    await page("page").findByText(`line of: ${rowId(first)}`);
    click("page", "Pin the added line chart");
    expect(page("page").getByText(/^pin: .*· 1 · from “outer drug”$/)).toBeTruthy();

    if (source === "fda") {
      click("page", "Products");
      expect(page("page").getByText(`rows: ${first}`)).toBeTruthy();
      expect(page("page").getByText("selected: none")).toBeTruthy();
    }
  });

  it("keeps two pages' rows, status, retry, filters and charts apart", async () => {
    saveTabs(sourceCase, "left", "right");
    const harness = createSearchHarness();
    const tab = (id: string) => <TabProvider tabId={id}><section aria-label={id}><Page panelLayout="compact" /></section></TabProvider>;
    harness.render(inApp(<>{tab("left")}{tab("right")}</>));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    const left = harness.posts[source].findIndex(post => JSON.stringify(post.body).includes("left drug"));

    // One row in the last 3 months, and one only the default 12 months hold.
    answer(harness, source, left, [first, { ndc: second, asOfDate: "2026-03-04" }]);
    const bothRows = `rows: ${rowId(first)}, ${rowId(second)}`;
    await page("left").findByText(bothRows);
    expect(page("right").getByText("table: loading")).toBeTruthy();

    // A failure lights up Search on its own page, which runs its own search again.
    harness.posts[source][1 - left].reject(400);
    await waitFor(() => expect(searchButton("right").disabled).toBe(false));
    expect(page("right").getByText("table: settled")).toBeTruthy();
    expect(searchButton("left").disabled).toBe(true);
    fireEvent.click(searchButton("right"));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(3));
    expect(JSON.stringify(harness.posts[source][2].body)).toContain("right drug");
    answer(harness, source, 2, [second]);
    await page("right").findByText(`rows: ${rowId(second)}`);
    expect(page("left").getByText(bothRows)).toBeTruthy();

    click("right", "Select first row");
    click("right", "Line chart of 1 selected");
    await page("right").findByText(`line of: ${rowId(second)}`);
    expect(page("left").getByText("selected: none")).toBeTruthy();
    expect(page("left").queryByText(/^line of:/)).toBeNull();

    click("left", "Select first row");
    click("left", "3 months");
    expect(page("left").getByText(`rows: ${rowId(first)}`)).toBeTruthy();
    expect(page("right").getByText(`rows: ${rowId(second)}`)).toBeTruthy();
    expect(page("right").getByText(`selected: ${rowId(second)}`)).toBeTruthy();
    expect(page("right").getByText(`line of: ${rowId(second)}`)).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(3);
  });

  it("tells a search with no matches from one whose matches the filters hide", async () => {
    saveTabs(sourceCase, "first");
    const harness = createSearchHarness();
    const onTryNadac = vi.fn();
    harness.render(inApp(
      <TryNadacContext value={onTryNadac}>
        <TabProvider tabId="first"><section aria-label="page"><Page panelLayout="compact" /></section></TabProvider>
      </TryNadacContext>,
    ));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, []);
    await page("page").findByText("table: settled");
    expect(page("page").getByText("rows: none")).toBeTruthy();
    expect(page("page").queryByText(/hidden\.$/)).toBeNull();
    if (source === "fda") {
      expect(page("page").getByText(HANDOFF)).toBeTruthy();
      click("page", "Search NADAC");
      expect(onTryNadac).toHaveBeenCalledWith("first drug");
    } else {
      expect(page("page").queryByRole("button", { name: "Search NADAC" })).toBeNull();
    }

    fireEvent.change(page("page").getByRole("combobox", { name: field }), { target: { value: "second drug" } });
    fireEvent.click(searchButton("page"));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    answer(harness, source, 1, [{ ndc: first, otc: true }]);
    await page("page").findByText(/OTC.* hidden\.$/);
    expect(page("page").getByText("rows: none")).toBeTruthy();
    expect(page("page").queryByRole("button", { name: "Search NADAC" })).toBeNull();

    fireEvent.click(within(page("page").getByText(/OTC.* hidden\.$/).closest<HTMLElement>("[role=alert]")!).getByRole("button"));
    expect(page("page").getByText(`rows: ${rowId(first)}`)).toBeTruthy();
    expect(page("page").queryByText(/hidden\.$/)).toBeNull();
  });

  it("gives the standalone action the dates asked for, and whether the search loaded", async () => {
    const harness = createSearchHarness();
    harness.render(inApp(<TabProvider tabId="blank"><section aria-label="page"><StatusPage /></section></TabProvider>));
    // Once app-init answers, so the search runs with its rules.
    await settle();
    expect(page("page").getByText("action: idle, none to none")).toBeTruthy();

    fireEvent.change(page("page").getByRole("combobox", { name: field }), { target: { value: "some drug" } });
    fireEvent.click(searchButton("page"));
    expect(page("page").getByText("action: pending, 2025-12-16 to 2026-12-16")).toBeTruthy();
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, source, 0, [first]);
    await page("page").findByText("action: ready, 2025-12-16 to 2026-12-16");

    // The load still covers 12 months.
    click("page", "3 months");
    expect(page("page").getByText("action: ready, 2026-09-16 to 2026-12-16")).toBeTruthy();
    await settle();
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("keeps a tab's draft, selection and added chart across a switch, which skips the other hidden tabs", async () => {
    const ids = ["one", "two", "three"];
    saveTabs(sourceCase, ...ids);
    const showTab = (id: string) => fireEvent.click(document.querySelector(`[data-tab-id="${id}"]`)!);
    const harness = createSearchHarness();
    harness.render(inApp(<Workspace onScreen />));

    // Show each tab once, so each has its result.
    for (const [index, id] of ids.entries()) {
      showTab(id);
      await waitFor(() => expect(harness.posts[source]).toHaveLength(index + 1));
      answer(harness, source, index, [first]);
      await page(id).findByText(`rows: ${rowId(first)}`);
    }

    showTab("one");
    fireEvent.change(page("one").getByRole("combobox", { name: field }), { target: { value: "a draft" } });
    click("one", "Select first row");
    click("one", "Line chart of 1 selected");
    await page("one").findByText(`line of: ${rowId(first)}`);
    await settle();

    renderedTabs.length = 0;
    showTab("two");
    showTab("one");
    await settle();
    expect(renderedTabs).not.toContain("three");
    expect(page("one").getByRole<HTMLInputElement>("combobox", { name: field }).value).toBe("a draft");
    expect(page("one").getByText(`selected: ${rowId(first)}`)).toBeTruthy();
    expect(page("one").getByText(`line of: ${rowId(first)}`)).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(3);
  });
});

it("shows no NADAC handoff where the host doesn't offer one", async () => {
  const fda = SOURCES[0];
  saveTabs(fda, "some");
  const harness = createSearchHarness();
  harness.render(inApp(<fda.TabProvider tabId="some"><section aria-label="page"><FdaSearch /></section></fda.TabProvider>));
  await waitFor(() => expect(harness.posts.fda).toHaveLength(1));
  answer(harness, "fda", 0, []);
  await page("page").findByText("table: settled");
  expect(page("page").queryByText(HANDOFF)).toBeNull();
});

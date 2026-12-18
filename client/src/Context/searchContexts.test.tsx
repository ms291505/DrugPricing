// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import useAppInit from "../hooks/useAppInit";
import useFdaSearch from "../hooks/useFdaSearch";
import { useNadacSearch } from "../hooks/useNadacSearch";
import { isTooManyRows } from "../library/apiErrors";
import { saveTabState } from "../library/persist";
import { createFdaCriteria, createNadacCriteria } from "../library/searchCriteria";
import { createSearchHarness, fdaResponse, nadacResponse } from "../test/searchHarness";
import { FdaSearchContextProvider } from "./FdaSearchContext";
import { useFdaSearchContext } from "./fdaSearchContexts";
import { NadacSearchContextProvider } from "./NadacSearchContext";
import { useNadacSearchContext } from "./nadacSearchContexts";
import { usePinnedItems } from "./pinnedItemsContexts";
import { BlankTabProvider, FdaTabProvider, NadacTabProvider } from "./TabProviders";

type ReaderViewProps = {
  name: string,
  term: string,
  includeOtc: boolean,
  selectedIds: ReadonlySet<unknown>,
  waiting: boolean,
  rows: number | undefined,
  error: unknown,
  onSearch: (term: string) => void,
  onIncludeOtc: () => void,
  onSelect: (id: string) => void,
};

/** One provider's state as text, and its actions as buttons. */
function ReaderView({ name, term, includeOtc, selectedIds, waiting, rows, error, onSearch, onIncludeOtc, onSelect }: ReaderViewProps) {
  const startup = useAppInit().status;
  return (
    <section aria-label={name}>
      <p>startup: {startup}</p>
      <p>term: {term || "none"}</p>
      <p>OTC: {includeOtc ? "shown" : "hidden"}</p>
      <p>selected: {[...selectedIds].join(", ") || "none"}</p>
      <p>search: {waiting ? "waiting" : "not waiting"}</p>
      <p>rows: {rows ?? "none"}</p>
      <p>refused: {isTooManyRows(error) ? "yes" : "no"}</p>
      <button onClick={() => onSearch(`${name} drug`)}>Search</button>
      <button onClick={onIncludeOtc}>Include OTC</button>
      <button onClick={() => onSelect(`${name} row`)}>Select</button>
    </section>
  );
}

function FdaReader({ name = "reader" }: { name?: string }) {
  const { criteria, setCriteria, search, selectedRows, setSelectedRows, waiting } = useFdaSearchContext();
  const { data, error } = useFdaSearch();
  return (
    <ReaderView
      name={name} term={criteria.proprietaryName} includeOtc={criteria.includeOtc} selectedIds={selectedRows.ids}
      waiting={waiting} rows={data?.products.length} error={error}
      onSearch={term => search({ proprietaryName: term, nonProprietaryName: "" })}
      onIncludeOtc={() => setCriteria(current => ({ ...current, includeOtc: true }))}
      onSelect={id => setSelectedRows({ type: "include", ids: new Set([id]) })}
    />
  );
}

function NadacReader({ name = "reader" }: { name?: string }) {
  const { criteria, setCriteria, search, selectedRows, setSelectedRows, waiting } = useNadacSearchContext();
  const { data, error } = useNadacSearch();
  return (
    <ReaderView
      name={name} term={criteria.ndcDescription} includeOtc={criteria.includeOtc} selectedIds={selectedRows.ids}
      waiting={waiting} rows={data?.prices.length} error={error}
      onSearch={term => search({ ndcDescription: term, ndc: "" })}
      onIncludeOtc={() => setCriteria(current => ({ ...current, includeOtc: true }))}
      onSelect={id => setSelectedRows({ type: "include", ids: new Set([id]) })}
    />
  );
}

const SOURCES = [
  {
    source: "fda" as const,
    /** Product NDCs, dashed as the FDA sends them. */
    ndcs: ["11111-111", "22222-222"],
    Provider: ({ children }: { children: ReactNode }) => <FdaSearchContextProvider>{children}</FdaSearchContextProvider>,
    TabProvider: FdaTabProvider,
    Reader: FdaReader,
    missing: "useFdaSearchContext requires FdaSearchContextProvider above the calling component.",
    saveTab: (tabId: string, term: string) => saveTabState(tabId, {
      type: "fda", criteria: { ...createFdaCriteria(), proprietaryName: term }, detailLevel: "package", pinnedItems: [],
    }),
  },
  {
    source: "nadac" as const,
    /** Package NDCs in NADAC's stored form. */
    ndcs: ["1111111101", "2222222201"],
    Provider: ({ children }: { children: ReactNode }) => <NadacSearchContextProvider>{children}</NadacSearchContextProvider>,
    TabProvider: NadacTabProvider,
    Reader: NadacReader,
    missing: "useNadacSearchContext requires NadacSearchContextProvider above the calling component.",
    saveTab: (tabId: string, term: string) => saveTabState(tabId, {
      type: "nadac", criteria: { ...createNadacCriteria(), ndcDescription: term }, pinnedItems: [],
    }),
  },
];

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const reader = (name = "reader") => within(screen.getByRole("region", { name }));
const press = (button: string, name?: string) => fireEvent.click(reader(name).getByRole("button", { name: button }));

function PinsReader() {
  return <p>pins: {usePinnedItems().length}</p>;
}

it("gives a blank tab an empty pin list", () => {
  createSearchHarness().render(<BlankTabProvider tabId="blank"><PinsReader /></BlankTabProvider>);
  expect(screen.getByText("pins: 0")).toBeTruthy();
});

describe.each(SOURCES)("the $source search context", ({ source, ndcs, Provider, TabProvider, Reader, missing, saveTab }) => {
  /** Answers a POST with this many rows, up to the source's `ndcs`. */
  const answer = (harness: ReturnType<typeof createSearchHarness>, index: number, rows: number) =>
    source === "fda"
      ? harness.posts.fda[index].resolve(fdaResponse(...ndcs.slice(0, rows)))
      : harness.posts.nadac[index].resolve(nadacResponse(...ndcs.slice(0, rows)));

  it("names the missing provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => { }); // React logs the error it rethrows.
    expect(() => render(<Reader />)).toThrow(missing);
  });

  it("has no provider in a blank tab", () => {
    vi.spyOn(console, "error").mockImplementation(() => { });
    const harness = createSearchHarness();
    expect(() => harness.render(<BlankTabProvider tabId="blank"><Reader /></BlankTabProvider>)).toThrow(missing);
  });

  it("reads a blank search without an error or a request", async () => {
    const harness = createSearchHarness();
    harness.render(<Provider><Reader /></Provider>);
    await reader().findByText("startup: success");
    expect(reader().getByText("term: none")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);
  });

  it("holds a search until startup answers", async () => {
    const harness = createSearchHarness({ startup: "pending" });
    harness.render(<Provider><Reader /></Provider>);
    press("Search");
    expect(reader().getByText("search: waiting")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);

    harness.startup.resolve();
    await reader().findByText("search: not waiting");
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, 0, 2);
    await reader().findByText("rows: 2");
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("holds a restored tab's search until the tab is active", async () => {
    saveTab("restored", "atorvastatin");
    const harness = createSearchHarness();
    const tab = (active: boolean) => <TabProvider tabId="restored" active={active}><Reader /></TabProvider>;
    const { rerender } = harness.render(tab(false));
    await reader().findByText("startup: success");
    expect(reader().getByText("term: atorvastatin")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(0);

    rerender(tab(true));
    await waitFor(() => expect(harness.posts[source]).toHaveLength(1));
    answer(harness, 0, 1);
    await reader().findByText("rows: 1");
    expect(harness.posts[source]).toHaveLength(1);
  });

  it("keeps two providers' criteria, selection, and results apart", async () => {
    const harness = createSearchHarness();
    harness.render(
      <>
        <Provider><Reader name="left" /></Provider>
        <Provider><Reader name="right" /></Provider>
      </>,
    );
    await reader("left").findByText("startup: success");

    press("Search", "left");
    press("Search", "right");
    expect(reader("left").getByText("term: left drug")).toBeTruthy();
    expect(reader("right").getByText("term: right drug")).toBeTruthy();

    press("Include OTC", "left");
    expect(reader("left").getByText("OTC: shown")).toBeTruthy();
    expect(reader("right").getByText("OTC: hidden")).toBeTruthy();

    press("Select", "right");
    expect(reader("left").getByText("selected: none")).toBeTruthy();
    expect(reader("right").getByText("selected: right row")).toBeTruthy();

    // Each search has its own request. A refusal isn't retried, and touches only its own search.
    await waitFor(() => expect(harness.posts[source]).toHaveLength(2));
    harness.posts[source][0].refuse();
    await reader("left").findByText("refused: yes");
    expect(reader("right").getByText("refused: no")).toBeTruthy();
    answer(harness, 1, 1);
    await reader("right").findByText("rows: 1");
    expect(reader("left").getByText("rows: none")).toBeTruthy();
    expect(harness.posts[source]).toHaveLength(2);

    // A new search clears only its own provider's selection.
    press("Select", "left");
    press("Search", "right");
    expect(reader("left").getByText("selected: left row")).toBeTruthy();
    expect(reader("right").getByText("selected: none")).toBeTruthy();
  });
});

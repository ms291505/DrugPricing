import { fireEvent, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { FdaSearchContextProvider } from "../Context/FdaSearchContext";
import { useFdaSearchContext } from "../Context/fdaSearchContexts";
import { NadacSearchContextProvider } from "../Context/NadacSearchContext";
import { useNadacSearchContext } from "../Context/nadacSearchContexts";
import { FdaTabProvider, NadacTabProvider } from "../Context/TabProviders";
import useAppInit from "../hooks/useAppInit";
import { useFdaSearchQuery, useRefinedFdaSearch } from "../hooks/useFdaSearchQuery";
import { useNadacSearchQuery, useRefinedNadacSearch } from "../hooks/useNadacSearchQuery";
import { isTooManyRows } from "../library/apiErrors";
import { toDateInput, type ChartDates, type DateWindow } from "../library/dates";
import { saveTabState } from "../library/persist";
import { createFdaCriteria, createNadacCriteria } from "../library/searchCriteria";
import type { SearchSource } from "../library/types";
import { fdaResponse, nadacResponse, type createSearchHarness, type ResponseRow } from "./searchHarness";

/*
 * Small readers of each search context and its query, for tests of the state and requests behind
 * the search pages without the pages themselves.
 */

const dateText = (time: number | null) => time === null ? "open" : toDateInput(time);

type ReaderProps = {
  name?: string,
  /** What Search searches for; by default a term of the reader's own. */
  drug?: string,
};

type ReaderViewProps = Required<ReaderProps> & {
  term: string,
  includeOtc: boolean,
  selectedIds: ReadonlySet<unknown>,
  waiting: boolean,
  rows: number | undefined,
  /** The rows and dates the page would show: the refined view. */
  shownRows: number,
  shownDates: DateWindow,
  error: unknown,
  onSearch: (term: string) => void,
  onIncludeOtc: () => void,
  onNarrowDates: (dates: ChartDates) => void,
  onSelect: (id: string) => void,
};

/** One provider's state as text, and its actions as buttons. */
function ReaderView({
  name, drug, term, includeOtc, selectedIds, waiting, rows, shownRows, shownDates, error,
  onSearch, onIncludeOtc, onNarrowDates, onSelect,
}: ReaderViewProps) {
  const startup = useAppInit().status;
  return (
    <section aria-label={name}>
      <p>startup: {startup}</p>
      <p>term: {term || "none"}</p>
      <p>OTC: {includeOtc ? "shown" : "hidden"}</p>
      <p>selected: {[...selectedIds].join(", ") || "none"}</p>
      <p>search: {waiting ? "waiting" : "not waiting"}</p>
      <p>rows: {rows ?? "none"}</p>
      <p>shown rows: {shownRows}</p>
      <p>shown dates: {dateText(shownDates.start)} to {dateText(shownDates.end)}</p>
      <p>refused: {isTooManyRows(error) ? "yes" : "no"}</p>
      <button onClick={() => onSearch(drug)}>Search</button>
      <button onClick={onIncludeOtc}>Include OTC</button>
      <button onClick={() => onNarrowDates({ kind: "recent", months: 3 })}>Last 3 months</button>
      <button onClick={() => onSelect(`${name} row`)}>Select</button>
    </section>
  );
}

function FdaReader({ name = "reader", drug = `${name} drug` }: ReaderProps) {
  const { criteria, setCriteria, search, selectedRows, setSelectedRows, waiting } = useFdaSearchContext();
  const { data, error } = useFdaSearchQuery();
  const { products, dateWindow } = useRefinedFdaSearch();
  return (
    <ReaderView
      name={name} drug={drug} term={criteria.proprietaryName} includeOtc={criteria.includeOtc} selectedIds={selectedRows.ids}
      waiting={waiting} rows={data?.products.length}
      shownRows={products.length} shownDates={dateWindow} error={error}
      onSearch={term => search({ proprietaryName: term, nonProprietaryName: "" })}
      onIncludeOtc={() => setCriteria(current => ({ ...current, includeOtc: true }))}
      onNarrowDates={dates => setCriteria(current => ({ ...current, dates }))}
      onSelect={id => setSelectedRows({ type: "include", ids: new Set([id]) })}
    />
  );
}

function NadacReader({ name = "reader", drug = `${name} drug` }: ReaderProps) {
  const { criteria, setCriteria, search, selectedRows, setSelectedRows, waiting } = useNadacSearchContext();
  const { data, error } = useNadacSearchQuery();
  const { prices, dateWindow } = useRefinedNadacSearch();
  return (
    <ReaderView
      name={name} drug={drug} term={criteria.ndcDescription} includeOtc={criteria.includeOtc} selectedIds={selectedRows.ids}
      waiting={waiting} rows={data?.prices.length}
      shownRows={prices.length} shownDates={dateWindow} error={error}
      onSearch={term => search({ ndcDescription: term, ndc: "" })}
      onIncludeOtc={() => setCriteria(current => ({ ...current, includeOtc: true }))}
      onNarrowDates={dates => setCriteria(current => ({ ...current, dates }))}
      onSelect={id => setSelectedRows({ type: "include", ids: new Set([id]) })}
    />
  );
}

/** What differs between the sources, for tests that run on both (`describe.each`). */
export const SOURCES = [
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

/** The queries of one reader, by its name. */
export const reader = (name = "reader") => within(screen.getByRole("region", { name }));
export const press = (button: string, name?: string) => fireEvent.click(reader(name).getByRole("button", { name: button }));

/** Answers a source's POST, by its index, with these rows. */
export const answer = (
  harness: ReturnType<typeof createSearchHarness>, source: SearchSource, index: number, rows: readonly ResponseRow[],
) =>
  source === "fda"
    ? harness.posts.fda[index].resolve(fdaResponse(...rows))
    : harness.posts.nadac[index].resolve(nadacResponse(...rows));

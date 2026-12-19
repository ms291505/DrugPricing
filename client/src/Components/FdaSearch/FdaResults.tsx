import { memo, useMemo } from "react";
import { FdaPackageResultTable, FdaProductResultTable } from "../ResultTables";
import type { FdaResultsInputs } from "../../hooks/useFdaSearchPage";
import useFdaChartSource from "../../hooks/useFdaChartSource";
import useNewSearchResult from "../../hooks/useNewSearchResult";
import usePriceChangeScans from "../../hooks/usePriceChangeScans";
import useAddedCharts from "../../hooks/useAddedCharts";
import { fdaResultsLabel, fdaRowCount, hiddenResultsHint, narrowToLabelers, revealFda } from "../../library/searchCriteria";
import { foundMessage, type Noun } from "../../library/searchToasts";
import { selectedChartPrices } from "../../library/chartSeries";
import type { FdaResultDetailLevel } from "../../library/types";
import SearchResultToast from "../ui/SearchResultToast";
import ResultsSection, { HiddenResultsNotice, ResultCards, ResultsReport, ResultsToolbar, TooManyRowsNotice } from "../ResultsSection";
import { isTooManyRows } from "../../library/apiErrors";
import DetailLevelSelect from "./DetailLevelSelect";
import NadacHandoffNotice from "./NadacHandoffNotice";

const ROW_NOUNS: Record<FdaResultDetailLevel, Noun> = {
  product: ["product", "products"],
  package: ["package", "packages"],
};

type Props = {
  /** One search's result, status and actions (`useFdaSearchPage`). */
  results: FdaResultsInputs,
};

/**
 * The FDA search's results at the tab's detail level: the toolbar, table, added charts and price
 * events, all reading the refined result. Hidden until the page has a search. It and everything
 * under it take the search from `results` and never read the nearest provider. Memoized (its one
 * prop is memoized) so the search panel's keystrokes don't re-render it.
 */
export default memo(function FdaResults({ results }: Props) {
  const {
    view, data, load, isLoading, isSuccess, error, criteria, setCriteria, selectedRows, setSelectedRows, detailLevel, setDetailLevel, lastSearch,
  } = results;
  const resultKey = useNewSearchResult(lastSearch, isSuccess);
  // The load as a fetch narrowed to the picks would hold it, whether or not it was filtered here.
  const narrowedData = useMemo(() => data && narrowToLabelers(data, criteria.labelers), [data, criteria.labelers]);
  const { products, dateWindow, hidden } = view;
  // The table, Line / Bar and added charts draw at the detail level; price change lists and their
  // scans list packages at every level.
  const levelSource = useFdaChartSource(results, detailLevel);
  const packageSource = useFdaChartSource(results, "package");
  const scans = usePriceChangeScans(packageSource.prices);
  const chartPrices = useMemo(() => selectedChartPrices(levelSource.prices, selectedRows.ids), [levelSource.prices, selectedRows]);
  // A new search, Clear search or a detail level change makes the rows another result's.
  const charts = useAddedCharts(lastSearch, detailLevel);
  // Adding a chart re-renders the page, but not the table.
  const table = useMemo(() => {
    const Table = detailLevel === "product" ? FdaProductResultTable : FdaPackageResultTable;
    return (
      <Table products={products} loading={isLoading} dateWindow={dateWindow} selection={selectedRows} onSelectionChange={setSelectedRows} />
    );
  }, [detailLevel, products, isLoading, dateWindow, selectedRows, setSelectedRows]);

  if (load === null) return null;

  const noun = ROW_NOUNS[detailLevel];
  const rowCount = fdaRowCount({ products }, detailLevel);
  const hint = isSuccess && rowCount === 0 ? hiddenResultsHint(hidden) : null;

  return (
    <>
      <SearchResultToast resultKey={resultKey} message={isSuccess ? foundMessage(rowCount, hidden.total, noun) : null} />
      <ResultsSection
        searchLabel={fdaResultsLabel(criteria)}
        toolbar={compact => (
          <ResultsToolbar source={levelSource} chartPrices={chartPrices} selectedCount={selectedRows.ids.size} charts={charts} scans={scans} compact={compact}
            end={<DetailLevelSelect level={detailLevel} onChange={setDetailLevel} disabled={isLoading || !data?.products.length} />} />
        )}
        status={compact => <ResultsReport scans={scans} charts={charts} chartSource={levelSource} compact={compact} />}
        notice={
          <>
            <NadacHandoffNotice result={isSuccess ? narrowedData : undefined} dateWindow={dateWindow} load={load}
              labelersPicked={criteria.labelers.length > 0} />
            {isTooManyRows(error) && <TooManyRowsNotice message={error.message} />}
            {hint && <HiddenResultsNotice hint={hint} noun={noun} onShow={() => setCriteria(prev => revealFda(prev, hint))} />}
          </>
        }
        table={table}
      >
        <ResultCards chartSource={levelSource} charts={charts} packageSource={packageSource} scans={scans} />
      </ResultsSection>
    </>
  );
});

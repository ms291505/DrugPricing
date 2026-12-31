import type { DateWindow } from "../../library/dates";
import type { GridColDef, GridRowSelectionModel } from "@mui/x-data-grid";
import { useMemo } from "react";
import { useAsOfReference } from "../../hooks/useAppInit";
import type { NadacPrice } from "../../library/types";
import { nadacRows, type NadacRow } from "../../library/resultRows";
import { activityColumn } from "./activityColumn";
import ResultTable from "./ResultTable";
import { createPriceColumns } from "./priceColumns";

const PRICE_COLUMNS = createPriceColumns<NadacRow>();

const COLUMNS: GridColDef<NadacRow>[] = [
  {
    field: "ndc",
    headerName: "NDC",
    cellClassName: "ndc-cell"
  },
  PRICE_COLUMNS.latest,
  {
    field: "ndcDescription",
    headerName: "Description",
  },
  activityColumn<NadacRow>(),
  PRICE_COLUMNS.latestDate,
  ...PRICE_COLUMNS.range,
];

const getRowId = (row: NadacRow) => row.ndc;

type Props = {
  nadacPrices: NadacPrice[],
  loading: boolean,
  dateWindow: DateWindow,
  /** The rows picked for Line and Bar, from the search the rows are from. */
  selection: GridRowSelectionModel,
  onSelectionChange: (selection: GridRowSelectionModel) => void,
}

/** The NADAC search's results: one row per NDC. */
export default function NadacResultTable({ nadacPrices, loading, dateWindow, selection, onSelectionChange }: Props) {
  const reference = useAsOfReference(dateWindow);
  const rows = useMemo(() => nadacRows(nadacPrices, reference), [nadacPrices, reference]);

  return (
    <ResultTable
      dateWindow={dateWindow}
      tableType="nadac"
      rows={rows}
      columns={COLUMNS}
      getRowId={getRowId}
      rowNoun="NDC"
      loading={loading}
      selection={selection}
      onSelectionChange={onSelectionChange}
    />
  );
}

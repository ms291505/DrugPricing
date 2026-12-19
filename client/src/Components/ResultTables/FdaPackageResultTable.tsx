import type { DateWindow } from "../../library/dates";
import type { GridColDef, GridRowSelectionModel } from "@mui/x-data-grid";
import { useMemo } from "react";
import { useAsOfReference } from "../../hooks/useAppInit";
import { isFdaProductOtc, type FdaProductDetail } from "../../library/types";
import { fdaPackageRows, type FdaPackageRow } from "../../library/resultRows";
import { formatStrength } from "../../library/strength";
import { activityColumn } from "./activityColumn";
import ResultTable from "./ResultTable";
import { createPriceColumns } from "./priceColumns";

const PRICE_COLUMNS = createPriceColumns<FdaPackageRow>();

const COLUMNS: GridColDef<FdaPackageRow>[] = [
  { field: "proprietaryName", headerName: "Brand Name" },
  { field: "ndcPackageCode", headerName: "Package NDC", cellClassName: "ndc-cell" },
  { field: "nonProprietaryName", headerName: "Generic Name", valueGetter: (_, row) => row.nonProprietaryName.join(", ") },
  PRICE_COLUMNS.latest,
  activityColumn<FdaPackageRow>(),
  { field: "dosageFormName", headerName: "Form", valueGetter: (_, row) => row.dosageFormName.replace(", ", ": ") },
  { field: "strengthNumber", headerName: "Strength", valueGetter: (_, row) => formatStrength(row) },
  { field: "packageDescription", headerName: "Package Description" },
  { field: "routeName", headerName: "Route", valueGetter: (_, row) => row.routeName.join(", ") },
  { field: "labelerName", headerName: "Labeler" },
  PRICE_COLUMNS.latestDate,
  ...PRICE_COLUMNS.range,
  { field: "productTypeName", headerName: "OTC Drug", valueGetter: (_, row) => isFdaProductOtc(row.productTypeName) ? "Yes" : "No" },
  { field: "productNdc", headerName: "Product NDC", cellClassName: "ndc-cell" },
  { field: "samplePackage", headerName: "Sample", valueGetter: (_, row) => row.samplePackage ? "Yes" : "No" },
];

const NARROW_ORDER = ["proprietaryName", "latestPrice", "ndcPackageCode"];

// Package NDC: the `ndc` of package-level prices.
const getRowId = (row: FdaPackageRow) => row.ndcPackageCode;

type Props = {
  /** The search's products after the page filter. */
  products: FdaProductDetail[],
  loading: boolean,
  dateWindow: DateWindow,
  /** The rows picked for Line and Bar, from the search the rows are from. */
  selection: GridRowSelectionModel,
  onSelectionChange: (selection: GridRowSelectionModel) => void,
}

/** The FDA search's results at package level: one row per package. */
export default function FdaPackageResultTable({ products, loading, dateWindow, selection, onSelectionChange }: Props) {
  const reference = useAsOfReference(dateWindow);
  const rows = useMemo(() => fdaPackageRows(products, reference), [products, reference]);

  return (
    <ResultTable
      dateWindow={dateWindow}
      tableType="fdaPackage"
      rows={rows}
      columns={COLUMNS}
      narrowOrder={NARROW_ORDER}
      getRowId={getRowId}
      rowNoun="package"
      loading={loading}
      selection={selection}
      onSelectionChange={onSelectionChange}
    />
  );
}

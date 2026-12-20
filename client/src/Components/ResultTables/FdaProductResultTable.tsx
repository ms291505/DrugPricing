import type { DateWindow } from "../../library/dates";
import type { GridColDef, GridRowSelectionModel } from "@mui/x-data-grid";
import { useMemo } from "react";
import { useAsOfReference } from "../../hooks/useAppInit";
import { isFdaProductOtc, type FdaProductDetail } from "../../library/types";
import { fdaProductRows, type FdaProductRow } from "../../library/resultRows";
import { formatStrength } from "../../library/strength";
import { activityColumn } from "./activityColumn";
import ResultTable from "./ResultTable";
import { createPriceColumns } from "./priceColumns";

const PRICE_COLUMNS = createPriceColumns<FdaProductRow>({
  mixedUnitsHint: "Switch Detail Level to Package to see each package's price.",
  averagesPackages: true,
});

const COLUMNS: GridColDef<FdaProductRow>[] = [
  { field: "proprietaryName", headerName: "Brand Name" },
  { field: "productNdc", headerName: "Product NDC", cellClassName: "ndc-cell" },
  { field: "nonProprietaryName", headerName: "Generic Name", valueGetter: (_, product) => product.nonProprietaryName.join(", ") },
  PRICE_COLUMNS.latest,
  activityColumn<FdaProductRow>(),
  { field: "dosageFormName", headerName: "Form", valueGetter: (_, product) => product.dosageFormName.replace(", ", ": ") },
  { field: "strengthNumber", headerName: "Strength", valueGetter: (_, product) => formatStrength(product) },
  { field: "routeName", headerName: "Route", valueGetter: (_, product) => product.routeName.join(", ") },
  { field: "labelerName", headerName: "Labeler" },
  PRICE_COLUMNS.latestDate,
  ...PRICE_COLUMNS.range,
  { field: "productTypeName", headerName: "OTC Drug", valueGetter: (_, product) => isFdaProductOtc(product.productTypeName) ? "Yes" : "No" },
  { field: "packageCount", headerName: "Packages", valueGetter: (_, product) => product.fdaPackageDetails.length },
];

const NARROW_ORDER = ["proprietaryName", "latestPrice", "productNdc"];

// Product NDC: the `ndc` of product-level prices.
const getRowId = (row: FdaProductRow) => row.productNdc;

type Props = {
  /** The search's products after the page filter. */
  products: FdaProductDetail[],
  loading: boolean,
  dateWindow: DateWindow,
  /** The rows picked for Line and Bar, from the search the rows are from. */
  selection: GridRowSelectionModel,
  onSelectionChange: (selection: GridRowSelectionModel) => void,
}

/** The FDA search's results at product level: one row per product. */
export default function FdaProductResultTable({ products, loading, dateWindow, selection, onSelectionChange }: Props) {
  const reference = useAsOfReference(dateWindow);
  const rows = useMemo(() => fdaProductRows(products, reference), [products, reference]);

  return (
    <ResultTable
      dateWindow={dateWindow}
      tableType="fdaProduct"
      rows={rows}
      columns={COLUMNS}
      narrowOrder={NARROW_ORDER}
      getRowId={getRowId}
      rowNoun="product"
      loading={loading}
      selection={selection}
      onSelectionChange={onSelectionChange}
    />
  );
}

import { useGridApiRef, GridFooter, GridFooterContainer, ColumnsPanelTrigger, Toolbar, ToolbarButton, DataGrid, GRID_CHECKBOX_SELECTION_COL_DEF, GridCellCheckboxRenderer, type GridColDef, type GridInitialState, type GridRenderCellParams, type GridRowId, type GridRowParams, type GridRowSelectionModel } from "@mui/x-data-grid";
import { Box, Button, Tooltip, Typography } from "@mui/material";
import { useMemo, useState } from "react";
import { DATA_GRID_PAGE_SIZES, DEFAULT_DATA_GRID_PAGE_SIZE } from "../../library/constants";
import AutosizeColumns from "./AutosizeColumns";
import ExpandableTable from "./ExpandableTable";
import useWidthTier from "../../hooks/useWidthTier";
import ViewColumnIcon from "@mui/icons-material/ViewColumn";
import { useSettings } from "../../Context/SettingsContext";
import { columnVisibilityModel, columnOverridesFromModel, DEFAULT_HIDDEN_COLUMNS, type ResultTableType } from "../../library/settings";
import { orderColumns } from "../../library/columnOrder";
import { applyColumnBounds, autosizeMaxWidths } from "../../library/columnBounds";
import { activityCounts } from "../../library/priceActivity";
import { formatWindow, type DateWindow } from "../../library/dates";
import type { PricedRow } from "../../library/resultRows";

type Props<R extends PricedRow> = {
  rows: R[],
  tableType: ResultTableType,
  /** The table's own columns; the selection checkboxes come first. Keep it stable (a module constant). */
  columns: GridColDef<R>[],
  /**
   * Field names to show first, in this order, when the table itself is narrow (below `sm`); the
   * other columns follow in `columns` order. Keep it stable (a module constant).
   */
  narrowOrder?: readonly string[],
  /** A row's id is the `ndc` of its chart prices, which Line and Bar filter the selection on. */
  getRowId: (row: R) => GridRowId,
  /** What a row is, for the checkbox tooltip of a row without prices: "product", "package". */
  rowNoun: string,
  loading: boolean,
  dateWindow: DateWindow,
  /** The rows picked for Line and Bar. */
  selection: GridRowSelectionModel,
  onSelectionChange: (selection: GridRowSelectionModel) => void,
}

const INITIAL_STATE: GridInitialState = {
  pagination: { paginationModel: { pageSize: DEFAULT_DATA_GRID_PAGE_SIZE } },
};

/** A narrow table's footer, where "Rows per page" shows only expanded, has room for a shorter label. */
const NARROW_LOCALE_TEXT = { paginationRowsPerPage: "Rows:" };

const hasPrices = (row: PricedRow) => row.priceSummaries.length > 0;
const isRowSelectable = (params: GridRowParams<PricedRow>) => hasPrices(params.row);

/**
 * The results table of a search page: one row per series, with the shared price columns
 * (`createPriceColumns`) and checkboxes that pick rows for Line and Bar. A row without prices can't
 * be charted, so it can't be selected, and its checkbox says why.
 */
export default function ResultTable<R extends PricedRow>({ rows, tableType, columns, narrowOrder, getRowId, rowNoun, loading, selection, onSelectionChange, dateWindow }: Props<R>) {
  const apiRef = useGridApiRef();
  const { settings, updateColumnOverrides } = useSettings();
  const overrides = settings.columnOverrides[tableType];
  const visibility = useMemo(() => columnVisibilityModel(DEFAULT_HIDDEN_COLUMNS[tableType], overrides), [overrides, tableType]);
  const [tableRef, widthTier] = useWidthTier<HTMLDivElement>();
  // The same column objects while the tier and narrow order stay: the grid keeps its sort, page,
  // selection and visibility. A new array (a tier flip changes the bounds; the narrow order flips
  // the order) resets dragged widths, and the columns are measured again anyway.
  const narrow = narrowOrder !== undefined && widthTier === "narrow";
  const tierColumns = useMemo(() => applyColumnBounds(columns, widthTier), [columns, widthTier]);
  const maxWidths = useMemo(() => autosizeMaxWidths(columns, widthTier), [columns, widthTier]);
  const allColumns = useMemo(
    () => [checkboxColumn<R>(rowNoun), ...(narrow && narrowOrder ? orderColumns(tierColumns, narrowOrder) : tierColumns)],
    [rowNoun, tierColumns, narrow, narrowOrder],
  );

  // Unchecking every row you can see clears the selection: the grid's uncheck-all keeps hidden
  // rows (`keepNonExistentRowsSelected`), which would leave a selection nobody can see or uncheck.
  const rowIds = useMemo(() => new Set(rows.map(getRowId)), [rows, getRowId]);
  const changeSelection = (model: GridRowSelectionModel) => {
    const keepsShownRow = [...model.ids].some(id => rowIds.has(id));
    onSelectionChange(model.ids.size > 0 && !keepsShownRow ? { type: "include", ids: new Set() } : model);
  };

  // Expand table's full-viewport view (`ExpandableTable`). The grid stays the same element.
  const [expanded, setExpanded] = useState(false);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);

  const windowText = dateWindow ? formatWindow(dateWindow, null) : null;

  const summary = (
    <Typography variant="body2" color="text.secondary" sx={{ px: 1, py: 0.5 }}>
      {rows.length} {rowNoun}{rows.length === 1 ? "" : "s"}
      {rows.length > 0 && `: ${activityCounts(rows.map(row => row.priceActivity))}`}
      {/* An open window (All dates) has no text here; the search panel shows the dates. */}
      {windowText ? ` · ${windowText}` : ""}
    </Typography>
  );

  return (
    <ExpandableTable summary={summary} compact={widthTier === "narrow"} expanded={expanded} onExpandedChange={setExpanded} onFrame={setFrame}>
      <DataGrid
        apiRef={apiRef}
        ref={tableRef}
        rowHeight={widthTier === "narrow" ? 44 : 52}
        columnHeaderHeight={widthTier === "narrow" ? 44 : 56}
        sx={theme => ({
          border: 0,
          width: "100%",
          minWidth: 0,
          "--DataGrid-rowBorderColor": theme.palette.divider,
          "& .MuiDataGrid-columnSeparator": { color: "divider" },
          "& .MuiDataGrid-withBorderColor": { borderColor: "divider" },
          "& .ndc-cell": { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
          "& .MuiTablePagination-toolbar": { minHeight: 44, px: 1 },
        })}
        checkboxSelection
        rows={rows}
        columns={allColumns}
        getRowId={getRowId}
        loading={loading}
        initialState={INITIAL_STATE}
        columnVisibilityModel={visibility}
        onColumnVisibilityModelChange={model => updateColumnOverrides(tableType, columnOverridesFromModel(DEFAULT_HIDDEN_COLUMNS[tableType], model))}
        slots={{ footer: ResultFooter }}
        slotProps={{
          ...gridPopupsIn(frame, expanded),
          // The expanded view has room for more rows, so a narrow one shows Rows per page too.
          footer: { resultTableType: tableType, compact: widthTier === "narrow", pageSizeShown: widthTier !== "narrow" || expanded },
          columnsManagement: {
            // MUI's Reset returns to the mount-time saved choices, not the app defaults.
            // The footer's Reset columns owns that action instead.
            disableResetButton: true,
            getTogglableColumns: columns => columns.filter(column => column.field !== GRID_CHECKBOX_SELECTION_COL_DEF.field).map(column => column.field),
          },
        }}
        hideFooterSelectedRowCount={widthTier === "narrow"}
        localeText={widthTier === "narrow" ? NARROW_LOCALE_TEXT : undefined}
        pageSizeOptions={DATA_GRID_PAGE_SIZES}
        isRowSelectable={isRowSelectable}
        rowSelectionModel={selection}
        onRowSelectionModelChange={changeSelection}
        // A selected row that the dates or a filter hide stays selected, so it comes back with the
        // filter for the next Line or Bar (`selectedChartPrices` charts only the shown rows). A new
        // search clears the selection in the search context.
        keepNonExistentRowsSelected
        disableRowSelectionExcludeModel
        // `AutosizeColumns` sizes a double-clicked column itself, within its autosize maximum.
        disableAutosize
      />
      <AutosizeColumns apiRef={apiRef} rows={rows} visibility={visibility} columns={allColumns} maxWidths={maxWidths} />
    </ExpandableTable>
  );
}

/**
 * Where the grid's popups go: into the expanded frame, so they're inside its modal dialog, else
 * the default (`<body>`). For the grid's `slotProps`: `basePopper` (the Columns panel, column
 * menus) and `basePagination` (the Rows per page menu, through the deprecated `SelectProps`, since
 * the grid sets the pagination's `slotProps` itself while loading).
 */
function gridPopupsIn(frame: HTMLDivElement | null, expanded: boolean) {
  if (!expanded || !frame) return {};
  const container = frame;
  return {
    basePopper: { material: { container } },
    basePagination: { material: { SelectProps: { MenuProps: { container } } } },
  };
}

/** The selection column, with a tooltip on the checkbox of a row that has no prices. */
function checkboxColumn<R extends PricedRow>(rowNoun: string): GridColDef<R> {
  return {
    ...GRID_CHECKBOX_SELECTION_COL_DEF,
    hideable: false,
    width: 44,
    minWidth: 44,
    renderCell: (params: GridRenderCellParams<R>) =>
      hasPrices(params.row) ? (
        <GridCellCheckboxRenderer {...params} />
      ) : (
        <Tooltip title={`No NADAC prices available for this ${rowNoun}`}>
          <span>
            <GridCellCheckboxRenderer {...params} />
          </span>
        </Tooltip>
      ),
  };
}

declare module "@mui/x-data-grid" {
  interface FooterPropsOverrides {
    resultTableType: ResultTableType;
    compact: boolean;
    pageSizeShown: boolean;
  }
}

function ResultFooter({ resultTableType, compact, pageSizeShown }: { resultTableType: ResultTableType, compact: boolean, pageSizeShown: boolean }) {
  const { settings, updateColumnOverrides } = useSettings();
  const defaults = DEFAULT_HIDDEN_COLUMNS[resultTableType];
  const visibility = columnVisibilityModel(defaults, settings.columnOverrides[resultTableType]);
  const canReset = Object.keys(columnOverridesFromModel(defaults, visibility)).length > 0;
  return (
    <GridFooterContainer sx={{ minHeight: 44 }}>
      <Toolbar aria-label="Results columns" render={(
        // The render replaces the grid's toolbar root, flex included: centered like the pagination beside it.
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-start", flex: "0 0 auto", borderBottom: 0, minHeight: 44, px: 0.5, gap: 1 }} />
      )}>
        <ColumnsPanelTrigger render={<ToolbarButton render={<Button size="small" variant="outlined" color="inherit" sx={{ color: "text.secondary", ...(compact && { minWidth: 0, px: 0.5 }) }} startIcon={<ViewColumnIcon />} />} />}>
          Columns
        </ColumnsPanelTrigger>
        {!compact && <ToolbarButton disabled={!canReset} render={<Button size="small" variant="outlined" color="inherit" sx={{ color: "text.secondary" }} />} onClick={() => updateColumnOverrides(resultTableType, {})}>
          Reset columns
        </ToolbarButton>}
      </Toolbar>
      <GridFooter sx={{
        border: 0, flex: "1 1 auto", minWidth: 0, minHeight: 44,
        ...(compact && {
          // The grid hides Rows per page below `sm` by window width; the more specific selectors win.
          "& .MuiTablePagination-root .MuiTablePagination-selectLabel": pageSizeShown ? { display: "block", m: 0 } : { display: "none" },
          "& .MuiTablePagination-root .MuiTablePagination-input": pageSizeShown ? { display: "inline-flex", ml: 0.5, mr: 1 } : { display: "none" },
          "& .MuiTablePagination-toolbar": { p: 0 },
          "& .MuiTablePagination-actions": { ml: 0 },
          "& .MuiTablePagination-displayedRows": { m: 0 },
        }),
      }} />
    </GridFooterContainer>
  );
}

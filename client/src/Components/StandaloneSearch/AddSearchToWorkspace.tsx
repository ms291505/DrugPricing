import toast from "react-hot-toast";
import { useId } from "react";
import { Box, Button, Tooltip } from "@mui/material";
import { useNavigate } from "react-router";
import { usePageVisible } from "../../Context/pageVisibility";
import { useWorkspaceActions, useWorkspaceReadOnly } from "../../Context/workspaceContexts";
import { usePinnedItems } from "../../Context/pinnedItemsContexts";
import type { FdaStandaloneActionProps } from "../../hooks/useFdaSearchPage";
import type { NadacStandaloneActionProps } from "../../hooks/useNadacSearchPage";
import { fdaTabTitle, nadacSearchLabel } from "../../library/searchCriteria";
import { copySearchToWorkspace } from "../../library/workspaceSearch";
import type { SearchStatus } from "../../library/searchStatus";
import type { DateWindow } from "../../library/dates";
import { isStorageReadOnly, type PersistedSearchTab } from "../../library/persist";

const SAVES = "Saves this search and its pins in this browser, in a new workspace tab.";

/**
 * Each source's page renders its action in the search panel (`StandaloneAction`) and gives it the
 * search on screen; only the pins, visibility and write availability are read here.
 * The button shows once a search has been run. Nothing renders while the page is hidden.
 */
function AddSearchToWorkspace({ state, dates, title, status }: {
  state: PersistedSearchTab, dates: DateWindow | undefined, title: string, status: SearchStatus,
}) {
  const descriptionId = useId();
  const { addSearchTab } = useWorkspaceActions();
  const readOnly = useWorkspaceReadOnly();
  const visible = usePageVisible();
  const navigate = useNavigate();
  const reason = readOnly ? "Reload to use the workspace changed in another browser tab or window."
    : status !== "ready" ? "Load a search successfully before adding it to your workspace." : "";
  if (!visible || status === "idle") return null;
  return (
    <Box sx={{ display: "flex", alignItems: "center", ml: "auto", minWidth: 0 }}>
      {/* `hidden` text is still read through aria-describedby, and only there. The tooltip
          describes its wrapper only while open (`describeChild`), so nothing is read twice. */}
      <span id={descriptionId} hidden>{reason || SAVES}</span>
      <Tooltip title={reason || SAVES} describeChild>
        <span>
          <Button type="button" variant="outlined" size="small" disabled={status !== "ready" || readOnly}
            aria-describedby={descriptionId}
            onClick={event => {
              if (event.detail > 1 || !dates || isStorageReadOnly()) return;
              const id = addSearchTab(copySearchToWorkspace(state, dates), title);
              if (id) void navigate("/workspace");
              else toast.error("Couldn't add the search: browser storage is full or unavailable.");
            }}>
            Add search to workspace
          </Button>
        </span>
      </Tooltip>
    </Box>
  );
}

export function AddFdaSearchToWorkspace({ criteria, dates, detailLevel, status }: FdaStandaloneActionProps) {
  const pinnedItems = usePinnedItems();
  return (
    <AddSearchToWorkspace state={{ type: "fda", criteria, detailLevel, pinnedItems }}
      dates={dates} title={fdaTabTitle(criteria)} status={status} />
  );
}

export function AddNadacSearchToWorkspace({ criteria, dates, status }: NadacStandaloneActionProps) {
  const pinnedItems = usePinnedItems();
  return (
    <AddSearchToWorkspace state={{ type: "nadac", criteria, pinnedItems }}
      dates={dates} title={nadacSearchLabel(criteria).toUpperCase()} status={status} />
  );
}

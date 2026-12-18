import { Box } from "@mui/material";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import { useWorkspaceActions } from "../../Context/workspaceContexts";
import { useTabInstanceContext } from "../../Context/TabInstanceContext";
import { useEffect } from "react";
import { usePinActions } from "../../Context/pinnedItemsContexts";
import SearchViewer from "./SearchViewer";

export default function Collection() {
  const { registerTab } = useWorkspaceActions();
  const { id: tabId } = useTabInstanceContext();
  const { addItems } = usePinActions();
  useEffect(
    () => registerTab(tabId, item => addItems([item])),
    [tabId, registerTab, addItems]
  );
  return (
    <Box sx={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <Box>
        This is a collection.
      </Box>
      <SearchViewer />
      <PinnedSection />
    </Box>
  )
}

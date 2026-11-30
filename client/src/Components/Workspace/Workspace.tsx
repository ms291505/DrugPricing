import { Box } from "@mui/material";
import { useWorkspacePanes, useWorkspaceTabs } from "../../Context/workspaceContexts";
import TabInstance from "./TabInstance";
import WorkspaceDrawer from "./WorkspaceDrawer";
import MobileDrawerFab from "./MobileDrawerFab";
import ReadOnlyNotice from "./ReadOnlyNotice";
import { CONSTANT } from "../../library/constants";

/** @param onScreen - false while another route is open; the workspace stays mounted, hidden. */
export default function Workspace({ onScreen }: { onScreen: boolean }) {
  const { fabBottom, fabHeight } = CONSTANT;
  const tabs = useWorkspaceTabs();
  const { paneAssignment } = useWorkspacePanes();
  return (
    <>
      <MobileDrawerFab />
      <Box
        sx={{
          display: "flex",
          minWidth: 0,
        }}
      >
        <WorkspaceDrawer />
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            flexGrow: 1,
            minWidth: 0,
            // Narrow layouts fix the drawer and tab buttons to the bottom edge. Room after the
            // tab lets its last row scroll above them; the page's own bottom padding adds the gap.
            pb: { xs: `calc(${fabBottom + fabHeight}px + env(safe-area-inset-bottom, 0px))`, md: 0 },
          }}
        >
          <ReadOnlyNotice />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr)",
              minWidth: 0,
            }}
          >
            {
              tabs.map(tab => (
                <TabInstance
                  key={tab.id}
                  visible={paneAssignment.includes(tab.id)}
                  onScreen={onScreen && paneAssignment.includes(tab.id)}
                  workspaceTab={tab}
                />
              ))
            }
          </Box>
        </Box>
      </Box>
    </>
  )
}

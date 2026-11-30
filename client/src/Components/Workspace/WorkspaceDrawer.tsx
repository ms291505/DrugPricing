import { Drawer, } from "@mui/material";
import { APP_DRAWER } from "../../library/constants.ts";
import DrawerContent from "./DrawerContent.tsx";
import { useMobileDrawer, useWorkspaceActions } from "../../Context/workspaceContexts.ts";

export default function WorkspaceDrawer() {
  const { mobileDrawerIsOpen } = useMobileDrawer();
  const { setMobileDrawerIsOpen } = useWorkspaceActions();

  const handleDrawerClose = () => {
    setMobileDrawerIsOpen(false);
  };

  return (
    <>
      <Drawer
        variant="temporary"
        open={mobileDrawerIsOpen}
        onClose={handleDrawerClose}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: APP_DRAWER.width },
          // No hover on a phone, so the tabs' menu buttons always show.
          '& .tab-menu-icon': { opacity: 1 },
        }}
        slotProps={{
          root: {
            keepMounted: true, // Better open performance on mobile.
          },
          paper: { elevation: 0 }
        }}
      >
        <DrawerContent inMobileDrawer />
      </Drawer>

      {/* Desktop Version */}
      <Drawer
        variant="permanent"
        open={true}
        sx={{
          display: { xs: "none", md: "block" },
          width: APP_DRAWER.width,
          flexShrink: 0,
          [`& .MuiDrawer-paper`]: { width: APP_DRAWER.width, boxSizing: 'border-box' },
        }}
        slotProps={{
          paper: { elevation: 0 }
        }}
      >
        <DrawerContent />
      </Drawer>
    </>
  )
}

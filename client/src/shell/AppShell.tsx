import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { Box, Container } from "@mui/material";
import { useLocation, useMatch } from "react-router";
import DrugPricingBar from "../Components/DrugPricingBar/DrugPricingBar";
import GlobalModal from "../Components/GlobalModal";
import StandaloneSearchHost from "../Components/StandaloneSearch";
import Workspace from "../Components/Workspace";
import type { SearchSource } from "../library/types";
import KeptPage from "./KeptPage";

type AppShellProps = {
  /** Whether the workspace is the page on screen. */
  isWorkspace: boolean,
  /** The standalone search on screen, or null on any other page. */
  source: SearchSource | null,
  /** The route list (`AppRoutes`). It draws the ordinary pages, and nothing for a kept one. */
  children: ReactNode,
};

/**
 * The bar, the modal, and one grid holding every page. The pages that stay mounted are here: the
 * workspace from the start, and each standalone search from its first visit. They and the ordinary
 * pages share row one; the standalone pins have row two.
 */
export default function AppShell({ isWorkspace, source, children }: AppShellProps) {
  const { pathname } = useLocation();
  // An ordinary page opens at its top. A kept page goes back to where it was (`KeptPage`).
  const isHelp = useMatch("/help/*") !== null;
  useLayoutEffect(() => {
    if (pathname === "/welcome" || pathname === "/about" || isHelp) window.scrollTo(0, 0);
  }, [pathname, isHelp]);
  const workspace = useMemo(() => <Workspace onScreen={isWorkspace} />, [isWorkspace]);

  return (
    <Container maxWidth="xl" sx={{ pb: 2 }}>
      <DrugPricingBar />
      <GlobalModal />
      <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)" }}>
        <KeptPage visible={isWorkspace}>{workspace}</KeptPage>
        <StandaloneSearchHost source={source} />
        {children}
      </Box>
    </Container>
  );
}

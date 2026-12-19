import { useEffect, useState } from "react";
import { Box, Container } from "@mui/material";
import { Navigate, Outlet, Route, Routes, useMatch } from "react-router";
import About from "../Components/About";
import DrugPricingBar from "../Components/DrugPricingBar/DrugPricingBar";
import GlobalModal from "../Components/GlobalModal";
import HelpContent from "../Components/Help/HelpContent";
import Welcome from "../Components/Welcome";
import { WorkspaceContextProvider } from "../Context/WorkspaceContext";
import { loadLastSearchSource, saveLastSearchSource } from "../library/persist";
import type { SearchSource } from "../library/types";
import AppShell from "./AppShell";

// Each kept page's path, for its entry in the route list and for telling whether it's on screen.
const WORKSPACE_PATH = "/workspace";
const SEARCH_SOURCE_PATH = "/search/:source";

/**
 * Every destination in the app. Opening Help directly is read-only: it mounts no workspace, so
 * nothing is restored or pruned. Once another page is visited, the shell stays mounted, on Help too.
 */
export default function AppRoutes() {
  const isHelp = useMatch("/help/*") !== null;
  const [enteredApp, setEnteredApp] = useState(!isHelp);
  if (!isHelp && !enteredApp) setEnteredApp(true);
  if (!enteredApp) return (
    <>
      <DrugPricingBar />
      <GlobalModal />
      <Routes>{helpRoutes}</Routes>
    </>
  );
  return (
    <WorkspaceContextProvider>
      <ShellRoutes />
    </WorkspaceContextProvider>
  );
}

const helpRoutes = (
  <>
    <Route path="/help/:topic?" element={<Container maxWidth="sm" sx={{ py: 3 }}><HelpContent standalone /></Container>} />
    <Route path="/help/*" element={<Navigate to="/help" replace />} />
  </>
);

/**
 * The routes inside the shell. The shell keeps the workspace and the standalone searches mounted
 * and shows the one on screen, so their entries here draw nothing.
 */
function ShellRoutes() {
  const isWorkspace = useMatch(WORKSPACE_PATH) !== null;
  const source = toSearchSource(useMatch(SEARCH_SOURCE_PATH)?.params.source);
  const [lastSource, setLastSource] = useState(() => source ?? loadLastSearchSource());
  if (source && source !== lastSource) setLastSource(source);
  useEffect(() => { if (source) saveLastSearchSource(source); }, [source]);

  return (
    <AppShell isWorkspace={isWorkspace} source={source}>
      <Routes>
        <Route path={WORKSPACE_PATH} element={null} />
        <Route path={SEARCH_SOURCE_PATH} element={source ? null : <Navigate to="/welcome" replace />} />
        <Route element={<OrdinaryPage />}>
          <Route path="/welcome" element={<Container maxWidth="md"><Welcome /></Container>} />
          <Route path="/about" element={<Container maxWidth="lg"><About /></Container>} />
          {helpRoutes}
        </Route>
        <Route path="/search" element={<Navigate to={`/search/${lastSource ?? "fda"}`} replace />} />
        <Route path="/fda-search" element={<Navigate to="/search/fda" replace />} />
        <Route path="/nadac-search" element={<Navigate to="/search/nadac" replace />} />
        <Route path="*" element={<Navigate to="/welcome" replace />} />
      </Routes>
    </AppShell>
  );
}

const toSearchSource = (param: string | undefined): SearchSource | null =>
  param === "fda" || param === "nadac" ? param : null;

/** Row one of the shell's grid, only while an ordinary page is open: left empty, it would cover a kept page. */
function OrdinaryPage() {
  return (
    <Box sx={{ gridArea: "1 / 1", minWidth: 0 }}>
      <Outlet />
    </Box>
  );
}

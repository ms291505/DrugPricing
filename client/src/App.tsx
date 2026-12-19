import HelpContent from "./Components/Help/HelpContent";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Container from "@mui/material/Container";
import { ThemeProvider } from "@mui/material/styles";
import { Box, CssBaseline } from "@mui/material";
import { THEMES } from "./theme";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useMatch } from "react-router";
import About from "./Components/About";
import DrugPricingBar from "./Components/DrugPricingBar/DrugPricingBar";
import { loadLastSearchSource, saveLastSearchSource, type SearchSource } from "./library/persist";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import KeptPage from "./Components/KeptPage";
import StandaloneSearchHost from "./Components/StandaloneSearch";
import { WorkspaceContextProvider } from "./Context/WorkspaceContext";
import { GlobalModalContextProvider } from "./Context/GlobalModalContext";
import { SettingsProvider, useSettings } from "./Context/SettingsContext";
import { Toaster } from "react-hot-toast"
import useMobile from "./hooks/useMobile";
import Workspace from "./Components/Workspace";
import Welcome from "./Components/Welcome";
import GlobalModal from "./Components/GlobalModal";
import { shouldRetry } from "./library/apiErrors";

// No refetch when the window regains focus or the network comes back: every mounted tab, hidden
// ones included, would refetch at once, and the data only changes weekly. No retry of a 4xx,
// which can't change (`shouldRetry`).
const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, refetchOnReconnect: false, retry: shouldRetry } },
});

export default function App() {
  return (
    <BrowserRouter>
      <SettingsProvider>
        <AppTheme>
          <CssBaseline />
          <QueryClientProvider client={queryClient}>
            <AppToaster />
            <GlobalModalContextProvider>
              <AppContent />
            </GlobalModalContextProvider>
          </QueryClientProvider>
        </AppTheme>
      </SettingsProvider>
    </BrowserRouter>
  );
}

const isHelpPath = (pathname: string) => pathname === "/help" || pathname.startsWith("/help/");

/** A direct Help visit is read-only. Once entered, the app stays mounted even on Help routes. */
function AppContent() {
  const { pathname } = useLocation();
  const isHelp = isHelpPath(pathname);
  const [enteredApp, setEnteredApp] = useState(!isHelp);
  if (!isHelp && !enteredApp) setEnteredApp(true);
  if (!enteredApp) return (
    <>
      <DrugPricingBar />
      <GlobalModal />
      <HelpRoutes />
    </>
  );
  return (
    <WorkspaceContextProvider>
      <AppShell />
    </WorkspaceContextProvider>
  );
}

function HelpRoutes() {
  return (
    <Routes>
      <Route path="/help/:topic?" element={<Container maxWidth="sm" sx={{ py: 3 }}><HelpContent standalone /></Container>} />
      <Route path="/help/*" element={<Navigate to="/help" replace />} />
    </Routes>
  );
}

/** The theme for the Settings color mode. */
function AppTheme({ children }: { children: React.ReactNode }) {
  const { colorMode } = useSettings().settings;
  return <ThemeProvider theme={THEMES[colorMode]}>{children}</ThemeProvider>;
}

// Phones keep the tab button at the bottom (`TabContextFab`), so toasts come from the top there.
function AppToaster() {
  const isMobile = useMobile();
  return <Toaster position={isMobile ? "top-center" : "bottom-center"} />;
}

function AppShell() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (pathname === "/welcome" || pathname === "/about" || isHelpPath(pathname)) window.scrollTo(0, 0);
  }, [pathname]);
  const matchedSource = useMatch("/search/:source")?.params.source;
  const source: SearchSource | null = matchedSource === "fda" || matchedSource === "nadac" ? matchedSource : null;
  const [lastSource, setLastSource] = useState(() => source ?? loadLastSearchSource());
  if (source && source !== lastSource) setLastSource(source);
  useEffect(() => { if (source) saveLastSearchSource(source); }, [source]);
  const isWorkspace = useMatch("/workspace") !== null;
  const workspace = useMemo(() => <Workspace onScreen={isWorkspace} />, [isWorkspace]);

  return (
    <Container maxWidth="xl" sx={{ pb: 2 }}>
      <DrugPricingBar />
      <GlobalModal />
      <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)" }}>
        <KeptPage visible={isWorkspace}>{workspace}</KeptPage>
        <StandaloneSearchHost source={source} />
        {!source && !isWorkspace && <Box sx={{ gridArea: "1 / 1", minWidth: 0 }}>
          {isHelpPath(pathname) ? <HelpRoutes /> : <Routes>
            <Route path="/about" element={<Container maxWidth="lg"><About /></Container>} />
            <Route path="/welcome" element={<Container maxWidth="md"><Welcome /></Container>} />
            <Route path="/search" element={<Navigate to={`/search/${lastSource ?? "fda"}`} replace />} />
            <Route path="/fda-search" element={<Navigate to="/search/fda" replace />} />
            <Route path="/nadac-search" element={<Navigate to="/search/nadac" replace />} />
            <Route path="*" element={<Navigate to="/welcome" replace />} />
          </Routes>}
        </Box>}
      </Box>
    </Container>
  );
}

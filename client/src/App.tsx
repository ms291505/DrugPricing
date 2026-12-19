import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@mui/material/styles";
import { CssBaseline } from "@mui/material";
import { THEMES } from "./theme";
import { BrowserRouter } from "react-router";
import { GlobalModalContextProvider } from "./Context/GlobalModalContext";
import { SettingsProvider, useSettings } from "./Context/SettingsContext";
import { Toaster } from "react-hot-toast"
import useMobile from "./hooks/useMobile";
import { shouldRetry } from "./library/apiErrors";
import AppRoutes from "./shell/AppRoutes";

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
              <AppRoutes />
            </GlobalModalContextProvider>
          </QueryClientProvider>
        </AppTheme>
      </SettingsProvider>
    </BrowserRouter>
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

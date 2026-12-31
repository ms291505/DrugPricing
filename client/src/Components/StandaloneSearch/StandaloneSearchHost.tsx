import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { useNavigate } from "react-router";
import { PageVisibleContext } from "../../Context/pageVisibility";
import { TryNadacContext, type NadacOffer } from "../../Context/searchNavigation";
import { StandalonePinsProvider } from "../../Context/StandaloneSearchProviders";
import { hiddenPaneSx } from "../../library/paneVisibility";
import type { SearchSource } from "../../library/types";
import PinnedSection from "../ExplorerGrid/PinnedSection";
import KeptPage from "../../shell/KeptPage";
import StandaloneSearch from "./StandaloneSearch";

/**
 * Standalone Search's two source pages and the pins they share, as items of the shell's grid: the
 * pages in row one, the pins in row two. Always rendered, with a null `source` on other routes.
 * Each page mounts on its first visit and stays mounted after it; nothing mounts before the first.
 */
export default function StandaloneSearchHost({ source }: { source: SearchSource | null }) {
  // Visits, not the remembered source `/search` goes to: a first visit can match that one.
  const [visited, setVisited] = useState<ReadonlySet<SearchSource>>(() => new Set(source ? [source] : []));
  if (source && !visited.has(source)) setVisited(new Set([...visited, source]));

  // Declarative router navigation changes identity by route; keep the handoff action stable.
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  useLayoutEffect(() => { navigateRef.current = navigate; }, [navigate]);
  const [offer, setOffer] = useState<NadacOffer | null>(null);
  const tryNadac = useCallback((description: string) => {
    setOffer({ description });
    void navigateRef.current("/search/nadac");
  }, []);

  // Element identity is stable across route switches, as in TabInstance.
  const fda = useMemo(() => <StandaloneSearch source="fda" />, []);
  const nadac = useMemo(() => <StandaloneSearch source="nadac" offer={offer} />, [offer]);
  const pins = useMemo(() => <PinnedSection />, []);

  if (visited.size === 0) return null;
  return (
    <TryNadacContext value={tryNadac}>
      <StandalonePinsProvider>
        {visited.has("fda") && <KeptPage visible={source === "fda"}>{fda}</KeptPage>}
        {visited.has("nadac") && <KeptPage visible={source === "nadac"}>{nadac}</KeptPage>}
        <Box sx={{ gridArea: "2 / 1", minWidth: 0, ...(source ? { mt: 2 } : { ...hiddenPaneSx, height: 0, overflow: "clip" }) }}>
          <PageVisibleContext value={source !== null}>{pins}</PageVisibleContext>
        </Box>
      </StandalonePinsProvider>
    </TryNadacContext>
  );
}

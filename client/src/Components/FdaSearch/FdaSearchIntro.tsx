import { Link, Typography } from "@mui/material";
import { useFdaSearchContext } from "../../Context/fdaSearchContexts";
import { useGlobalModalActions } from "../../Context/globalModalContexts";

/**
 * One line under the panel, until a search is applied, on what the FDA data adds. It's short so that on a phone it
 * shows above the fold under the panel, for visitors who skipped Welcome's "Find prices more easily with FDA data".
 */
export default function FdaSearchIntro() {
  const { criteria } = useFdaSearchContext();
  const { openHelp } = useGlobalModalActions();
  if (criteria.proprietaryName !== "" || criteria.nonProprietaryName !== "") return null;
  return (
    <Typography variant="body2" sx={{ color: "text.secondary", px: { xs: 1.5, md: 2 } }}>
      Narrow your results by dosage form, strength, route, or labeler under <strong>More filters</strong>.{" "}
      <Link component="button" type="button" onClick={() => openHelp("the-fda-directory")} sx={{ typography: "body2", verticalAlign: "baseline" }}>
        Why FDA data?
      </Link>
    </Typography>
  );
}

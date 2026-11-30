import { Alert, Button } from "@mui/material";
import { useWorkspaceReadOnly } from "../../Context/workspaceContexts";

/**
 * Says the workspace stopped saving after another window changed it, and stays until reload, so
 * dismissing the toast (`WorkspaceContext`) never hides that changes here are lost. Mounted once
 * above the tabs. Not a live region: the toast announces the change, and this would repeat it.
 */
export default function ReadOnlyNotice() {
  const readOnly = useWorkspaceReadOnly();
  if (!readOnly) return null;
  return (
    <Alert severity="warning" role="note" sx={{ mx: 1, mt: 1, py: 0, alignItems: "center" }}
      action={<Button color="inherit" size="small" sx={{ minHeight: { xs: 44, md: 0 } }} onClick={() => window.location.reload()}>Reload</Button>}>
      Workspace is read-only: it changed in another browser tab or window.
    </Alert>
  );
}

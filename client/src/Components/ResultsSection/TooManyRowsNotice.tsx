import { Alert, Box } from "@mui/material";
import HelpButton from "../Help/HelpButton";

type Props = {
  /** The server's refusal, which names the limit and how to narrow the search; null without one. */
  message: string | null,
};

/**
 * Says the search matched too many prices to show, in place of results. Not a toast: one would go
 * away and leave an empty table with nothing to explain it. Stays until the next search.
 *
 * Keep it mounted with a null message before the refusal arrives: its status region has to be on
 * the page first for a screen reader to announce the change. That region is the only announcement,
 * so the Alert gives up its own `alert` role, which would say it twice.
 */
export default function TooManyRowsNotice({ message }: Props) {
  return (
    // While empty it leaves the layout, or the gaps around it would show. `display: none` would
    // take the region away from screen readers too.
    <Box sx={message === null ? { position: "absolute" } : { display: "flex", alignItems: "center", gap: 1 }}>
      <Box role="status" sx={{ flex: 1 }}>
        {message !== null && <Alert severity="warning" role="none">{message}</Alert>}
      </Box>
      {message !== null && <HelpButton topic="searching" />}
    </Box>
  );
}

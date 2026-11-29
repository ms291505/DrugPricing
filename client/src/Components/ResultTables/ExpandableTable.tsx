import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, Button, Unstable_TrapFocus as FocusTrap } from "@mui/material";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen";
import { usePageVisible } from "../../Context/pageVisibility";
import { holdsFocus } from "../ui/focus";

/**
 * Popups the grid and its footer open outside the frame (the Columns panel, a column menu, the
 * rows-per-page list). While one of them holds focus, the frame's trap stands aside: it would
 * pull focus back, and the popup's own trap would pull it out again.
 */
const POPUP = ".MuiPopper-root, .MuiPopover-root, .MuiModal-root, .MuiDataGrid-panel, .MuiDataGrid-menu";

type Props = {
  /** The table's count line, at the left of Expand table and Close. */
  summary: ReactNode,
  /** The table's narrow tier: a 44px toggle. */
  compact: boolean,
  /** Whether the user expanded the table; the table keeps it to show more of its footer. */
  expanded: boolean,
  onExpandedChange: (expanded: boolean) => void,
  /** The grid. It stays the same element, so it keeps its sort, page, selection and widths. */
  children: ReactNode,
};

/**
 * A results table that Expand table turns into a full-viewport view and Close (or Escape) turns
 * back. The grid isn't moved or remounted: the frame around it becomes `position: fixed`, so the
 * grid keeps all its state, and a spacer of the frame's height holds its place in the page, which
 * doesn't scroll meanwhile. Focus stays in the expanded view (a modal dialog), and closing moves
 * it to the toggle if it was in the table.
 *
 * Only this frame re-renders on a page being shown or hidden; the grid, passed in as children,
 * doesn't. A page that's hidden (another tab or route) shows its table in place, and
 * the view comes back expanded when the page is shown again.
 */
export default function ExpandableTable({ summary, compact, expanded, onExpandedChange, children }: Props) {
  const pageVisible = usePageVisible();
  const open = expanded && pageVisible;
  const frameRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [spacerHeight, setSpacerHeight] = useState(0);

  const expand = () => {
    setSpacerHeight(frameRef.current?.offsetHeight ?? 0);
    onExpandedChange(true);
  };

  // Close (or Escape) from inside the table, such as a cell, would leave focus in a grid that
  // moved under it, so it goes to the toggle. After a tap on iOS nothing holds focus, and nothing
  // moves. The toggle is the same button in both states, so focus on it stays put.
  const close = () => {
    const returnFocus = holdsFocus(frameRef.current);
    onExpandedChange(false);
    if (returnFocus) requestAnimationFrame(() => toggleRef.current?.focus({ preventScroll: true }));
  };

  // The page behind the expanded view doesn't scroll.
  useEffect(() => {
    if (!open) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open]);

  const keyDown = (event: KeyboardEvent) => {
    // Escape in a popup (the Columns panel, a menu) closes only that popup: its keydown bubbles
    // here through the React tree from outside the frame's DOM.
    if (!open || event.key !== "Escape" || event.defaultPrevented) return;
    if (!frameRef.current?.contains(event.target as Node)) return;
    event.preventDefault();
    close();
  };

  return (
    <>
      <FocusTrap
        open={open}
        disableRestoreFocus
        isEnabled={() => !(document.activeElement?.closest(POPUP) && !holdsFocus(frameRef.current))}
      >
        <Box
          ref={frameRef}
          role={open ? "dialog" : undefined}
          aria-modal={open ? true : undefined}
          aria-label={open ? "Expanded results table" : undefined}
          tabIndex={open ? -1 : undefined}
          onKeyDown={keyDown}
          sx={theme => ({
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
            outline: "none",
            ...(open ? {
              position: "fixed",
              inset: 0,
              // Under the grid's panels and menus and the app's modals (all `modal`), over the app
              // bar, the drawer and the workspace buttons.
              zIndex: theme.zIndex.modal - 1,
              bgcolor: "background.paper",
              p: { xs: 0, sm: 1 },
              boxSizing: "border-box",
              "& > .MuiDataGrid-root": { flex: "1 1 0", minHeight: 0 },
            } : {
              width: "100%",
            }),
          })}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, pr: 0.5 }}>
            <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>{summary}</Box>
            <Button
              ref={toggleRef}
              size="small"
              color="inherit"
              onClick={open ? close : expand}
              startIcon={open ? <CloseFullscreenIcon /> : <OpenInFullIcon />}
              sx={{ flex: "0 0 auto", color: "text.secondary", ...(compact && { minHeight: 44 }) }}
            >
              {open ? "Close" : "Expand table"}
            </Button>
          </Box>
          {children}
        </Box>
      </FocusTrap>
      {open && <Box aria-hidden sx={{ height: spacerHeight, flex: "0 0 auto" }} />}
    </>
  );
}

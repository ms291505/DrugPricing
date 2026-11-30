import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, Button, Unstable_TrapFocus as FocusTrap } from "@mui/material";
import { useForkRef } from "@mui/material/utils";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen";
import { usePageVisible } from "../../Context/pageVisibility";
import { holdsFocus } from "../ui/focus";

/** The grid's popups: the Columns panel and column menus (poppers), and Rows per page (a modal menu). */
const POPUP = ".MuiPopper-root, .MuiModal-root";

type Props = {
  /** The table's count line, at the left of Expand table and Close. */
  summary: ReactNode,
  /** The table's narrow tier: a 44px toggle. */
  compact: boolean,
  /** Whether the user expanded the table; the table keeps it to show more of its footer. */
  expanded: boolean,
  onExpandedChange: (expanded: boolean) => void,
  /**
   * The frame. While expanded, the table portals the grid's popups into it (`gridPopupsIn` in `ResultTable`), so
   * they're inside the modal dialog for screen readers and the focus trap.
   */
  onFrame: (frame: HTMLDivElement | null) => void,
  /** The grid. It stays the same element, so it keeps its sort, page, selection and widths. */
  children: ReactNode,
};

/**
 * A results table that Expand table turns into a full-viewport view and Close (or Escape) turns
 * back. The grid isn't moved or remounted: the frame around it becomes `position: fixed`, so the
 * grid keeps all its state, and a spacer of the frame's height holds its place in the page, which
 * doesn't scroll meanwhile. Focus stays in the expanded view (a modal dialog), and closing moves
 * it to the toggle if it was in the table. The grid's popups open inside the frame meanwhile, so
 * they're part of the dialog.
 *
 * Only this frame re-renders on a page being shown or hidden; the grid, passed in as children,
 * doesn't. A page that's hidden (another tab or route) shows its table in place, and
 * the view comes back expanded when the page is shown again.
 */
export default function ExpandableTable({ summary, compact, expanded, onExpandedChange, onFrame, children }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const handleFrameRef = useForkRef(frameRef, onFrame);
  const pageVisible = usePageVisible();
  const open = expanded && pageVisible;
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

  // The page behind the expanded view doesn't scroll. iOS Safari scrolls the page on a swipe even
  // with `overflow: hidden`, so the body is pinned in place (`position: fixed` at the scroll
  // offset), and `<html>` hides the scroll bar. Never the body's `overflow` or `padding-right`:
  // MUI's modals save and restore those on their own, and two owners of one value restoring out
  // of order (a menu closing after the page was hidden) would leave the page locked.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement.style;
    const body = document.body.style;
    const saved = { overflow: root.overflow, position: body.position, top: body.top, left: body.left, right: body.right };
    const { scrollX, scrollY } = window;
    const frame = frameRef.current;
    root.overflow = "hidden";
    Object.assign(body, { position: "fixed", top: `-${scrollY}px`, left: "0", right: "0" });
    return () => {
      root.overflow = saved.overflow;
      Object.assign(body, { position: saved.position, top: saved.top, left: saved.left, right: saved.right });
      // Back to where the page was, unless it's being hidden: the page now shown keeps its own.
      // (Older Safari has no `checkVisibility`; it then always scrolls back.)
      if (frame?.checkVisibility?.() ?? true) window.scrollTo(scrollX, scrollY);
    };
  }, [open]);

  const keyDown = (event: KeyboardEvent) => {
    // Escape in a popup (the Columns panel, a menu) closes only that popup. The Columns panel
    // closes on Escape without stopping it, so it bubbles here.
    if (!open || event.key !== "Escape" || event.defaultPrevented) return;
    if ((event.target as Element).closest?.(POPUP)) return;
    event.preventDefault();
    close();
  };

  return (
    <>
      <FocusTrap open={open} disableRestoreFocus>
        <Box
          ref={handleFrameRef}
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
              // Under the app's modals (`modal`) and toasts, over the app bar, the drawer and the
              // workspace buttons. The grid's popups are inside it.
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

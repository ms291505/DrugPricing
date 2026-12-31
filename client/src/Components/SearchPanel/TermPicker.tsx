import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Box, Button, Dialog, DialogTitle, TextField } from "@mui/material";
import { visuallyHidden } from "@mui/utils";
import { usePageVisible } from "../../Context/pageVisibility";

/** Marks the history entry an open picker pushed, so only that picker consumes it. */
const PICKER_STATE_KEY = "termPicker";
/**
 * Entries outlive a reload, so each page load numbers its own: a stale entry from before a
 * reload never matches a picker opened after it.
 */
const PAGE_LOAD = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
let nextPickerEntry = 1;

const ownsTopEntry = (entry: string) => (window.history.state as Record<string, unknown> | null)?.[PICKER_STATE_KEY] === entry;

/**
 * Browser Back closes an open picker: opening pushes an entry for the same address, Back pops it
 * and calls `onBack`, and every other close consumes it, so the next Back navigates as before. The
 * entry copies the router's state, so React Router reads the pop as a stay on the same page.
 */
function usePickerHistory(open: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);
  useEffect(() => { onBackRef.current = onBack; });
  useEffect(() => {
    if (!open) return;
    const entry = `${PAGE_LOAD}-${nextPickerEntry++}`;
    window.history.pushState({ ...window.history.state, [PICKER_STATE_KEY]: entry }, "");
    let popped = false;
    const handlePop = () => {
      if (ownsTopEntry(entry)) return;
      popped = true;
      onBackRef.current();
    };
    window.addEventListener("popstate", handlePop);
    return () => {
      window.removeEventListener("popstate", handlePop);
      // Closed by Done, Cancel or Escape, or unmounted: give back only this picker's own entry.
      if (!popped && ownsTopEntry(entry)) window.history.back();
    };
  }, [open]);
}

/** The visible part of the page: its top and height, above the on-screen keyboard. */
type VisibleArea = { top: number, height: number };

/**
 * iOS Safari lays the keyboard over the page without resizing it (and `100dvh` ignores it), and
 * may scroll the page to show the focused text box, so the dialog follows the visual viewport.
 */
function useVisibleArea(enabled: boolean): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport) return;
    const update = () => setArea({ top: viewport.offsetTop, height: viewport.height });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [enabled]);
  return enabled ? area : null;
}

type Props = {
  open: boolean,
  /** The field's label: the dialog's title and its text box's label. */
  label: string,
  placeholder?: string,
  /** The text box's id and name, as the panel's field has them. */
  inputId: string,
  inputName: string,
  /** Its opener focuses it in the same tap, so iOS opens the keyboard. */
  inputRef: RefObject<HTMLInputElement | null>,
  inputValue: string,
  onInputChange: (text: string) => void,
  /** The draft's message, linked to the text box as its helper text (`aria-describedby`). */
  error?: boolean,
  helperText?: string,
  /** The keyboard's done key (Enter). */
  onEnter: () => void,
  /** Cancel, Escape, browser Back, or the page going out of sight: discard the edits. */
  onCancel: () => void,
  onDone: () => void,
  /** Above the list, scrolling with it, such as Labeler's picks: many picks never crowd out the matches. */
  header?: ReactNode,
  /** The matches. */
  children: ReactNode,
  /** Under the list: notes the user sees, such as "Can't find a company?". */
  footer?: ReactNode,
  /** Read out without moving focus: match counts and notes. Hidden from sight, since the list shows them. */
  status: string,
};

/**
 * A full-screen picker for a term field on a phone, where the keyboard takes about half the screen
 * and a dropdown has no room. It edits a draft the field keeps: Done applies it, every other close
 * discards it. Its opener mounts it in the tap and focuses the text box there, or iOS won't open
 * the keyboard; so there's no transition, and the dialog doesn't move focus itself.
 */
export default function TermPicker({
  open, label, placeholder, inputId, inputName, inputRef, inputValue, onInputChange, error, helperText, onEnter, onCancel, onDone,
  header, children, footer, status,
}: Props) {
  const pageVisible = usePageVisible();
  usePickerHistory(open, onCancel);
  useEffect(() => { if (open && !pageVisible) onCancel(); }, [open, pageVisible, onCancel]);
  const area = useVisibleArea(open);
  const titleId = `${inputId}-picker-title`;

  return (
    <Dialog
      open={open}
      fullScreen
      onClose={onCancel}
      transitionDuration={0}
      disableAutoFocus
      disableRestoreFocus
      aria-labelledby={titleId}
      slotProps={{
        container: { sx: { alignItems: "flex-start" } },
        // No elevation: its overlay would set the paper apart from the list's sticky headers.
        paper: { elevation: 0, sx: { mt: area ? `${area.top}px` : 0, height: area ? `${area.height}px` : "100dvh", maxHeight: area ? `${area.height}px` : "100dvh" } },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1, borderBottom: 1, borderColor: "divider" }}>
        <Button onClick={onCancel} sx={{ minHeight: 44 }}>Cancel</Button>
        <DialogTitle id={titleId} component="h2" sx={{ flex: 1, textAlign: "center", px: 0, py: 1, typography: "h6" }}>{label}</DialogTitle>
        <Button onClick={onDone} sx={{ minHeight: 44 }}>Done</Button>
      </Box>
      <Box sx={{ px: 2, pt: 2 }}>
        <TextField
          fullWidth
          inputRef={inputRef}
          id={inputId}
          name={inputName}
          label={label}
          placeholder={placeholder}
          value={inputValue}
          error={error}
          helperText={helperText}
          onChange={event => onInputChange(event.target.value)}
          onKeyDown={event => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            onEnter();
          }}
          slotProps={{ htmlInput: { enterKeyHint: "done", autoComplete: "off", autoCapitalize: "none", autoCorrect: "off", spellCheck: false } }}
        />
      </Box>
      {/* Only the text box stays put: the header scrolls with the matches, so neither can take
          all of the height the keyboard leaves. */}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" }}>
        {header && <Box sx={{ px: 2 }}>{header}</Box>}
        {children}
        {footer}
      </Box>
      {/* Always mounted, so a screen reader hears it change. */}
      <Box role="status" sx={visuallyHidden}>{status}</Box>
    </Dialog>
  );
}

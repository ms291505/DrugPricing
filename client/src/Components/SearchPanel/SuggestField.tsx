import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { flushSync } from "react-dom";
import {
  Autocomplete, Box, List, ListItemButton, ListItemIcon, ListSubheader, TextField, Typography, useMediaQuery, useTheme,
  type SxProps, type Theme,
} from "@mui/material";
import { useForkRef } from "@mui/material/utils";
import NorthWestIcon from "@mui/icons-material/NorthWest";
import { usePageVisible } from "../../Context/pageVisibility";
import { useFdaNames, useNadacNames } from "../../hooks/useDrugNames";
import type { DateWindow } from "../../library/dates";
import { suggestFdaNames, suggestNadacNames, type NameSuggestion } from "../../library/drugNames";
import TermOpener from "./TermOpener";
import TermPicker from "./TermPicker";

/** Where a field's suggestions come from, with the page's filters that decide what's offered. */
export type SuggestSource =
  | { source: "nadac", includeOtc: boolean, /** The search's requested window. */ dates: DateWindow }
  | { source: "brand" | "generic", includeOtc: boolean };

const MATCHES_GROUP = "Matches";
const FUZZY_GROUP = "Did you mean";
const groupOf = (suggestion: NameSuggestion) => suggestion.tier <= 3 ? MATCHES_GROUP : FUZZY_GROUP;

type Props = {
  /** The input's id, unique on the page, and its name. */
  id: string,
  name: string,
  label: string,
  placeholder?: string,
  /** The panel's draft: typed text and picks both write it, and Search applies it. */
  value: string,
  onChange: (value: string) => void,
  error?: string,
  /** The message for some text, checked against the value and the picker's draft; overrides `error`. */
  validate?: (text: string) => string | undefined,
  suggest: SuggestSource,
  size: "small" | "medium",
  /** The panel's first term, which Clear search and a new tab focus. */
  firstTerm?: boolean,
  inputRef?: Ref<HTMLElement>,
  sx?: SxProps<Theme>,
};

/**
 * A drug-name term with suggestions matched in the browser (`drugNames.ts`), misspellings
 * included. Free text still searches as typed; a pick only fills the field, and Search or Enter
 * applies it. The list is fetched when the field is first used, so a restored tab sends nothing,
 * and if it fails the field stays a plain text field.
 *
 * On a phone (below `sm`, by window width) the field is a button that opens a full-screen picker
 * (`TermPicker`), as Labeler's does: a tapped suggestion or Done fills the field, and every other
 * close leaves it as it was.
 */
export default function SuggestField({
  id, name, label, placeholder, value, onChange, error: fixedError, validate, suggest, size, firstTerm, inputRef, sx,
}: Props) {
  const error = validate ? validate(value) : fixedError;
  const pageVisible = usePageVisible();
  const phone = useMediaQuery(useTheme().breakpoints.down("sm"), { noSsr: true });
  const [used, setUsed] = useState(false);
  // Open only while the user types: text set by code (a restored tab, Clear search, the FDA to
  // NADAC handoff) leaves the list closed.
  const [open, setOpen] = useState(false);
  // Enter picks an option only when the keyboard highlighted it; with the mouse resting on one,
  // Enter searches what was typed.
  const highlightReason = useRef<string>("auto");

  const nadac = useNadacNames(used && suggest.source === "nadac");
  const fda = useFdaNames(used && suggest.source !== "nadac");

  // The phone picker's own copy of the text, applied by a pick or Done.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const openerRef = useRef<HTMLButtonElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  // On a phone the opener is the first term that Clear search and a new tab focus.
  const openerFirstTermRef = useForkRef(openerRef, inputRef as Ref<HTMLButtonElement>);
  // Crossing the breakpoint unmounts one form of the field: leaving phone mode (a phone turned
  // to landscape) drops the picker's edits, and entering it closes the dropdown, so coming back
  // doesn't reopen it without a keystroke.
  if (!phone && pickerOpen) setPickerOpen(false);
  if (phone && open) setOpen(false);
  // Back on the opener once the picker has closed, unless the page went out of sight. After the
  // commit, so a close from browser Back doesn't lose focus to the dialog's focus trap.
  const returnFocus = useRef(false);
  useEffect(() => {
    if (pickerOpen || !returnFocus.current) return;
    returnFocus.current = false;
    openerRef.current?.focus({ preventScroll: true });
  }, [pickerOpen]);

  const typed = pickerOpen ? draft : value;
  const { includeOtc } = suggest;
  const dates = suggest.source === "nadac" ? suggest.dates : null;
  const field = suggest.source;
  const suggestions = useMemo(() => {
    if (field === "nadac") return nadac.index ? suggestNadacNames(nadac.index, typed, { includeOtc, window: dates! }) : [];
    return fda.index ? suggestFdaNames(fda.index, field, typed, { includeOtc }) : [];
  }, [field, nadac.index, fda.index, typed, includeOtc, dates]);

  const status = suggestions.length === 0 ? ""
    : `${suggestions.length} ${suggestions.length === 1 ? "suggestion" : "suggestions"}.`;

  if (phone) {
    const openPicker = () => {
      setUsed(true);
      // Mounted and focused within the tap, or iOS won't open the keyboard.
      flushSync(() => {
        setDraft(value);
        setPickerOpen(true);
      });
      pickerInputRef.current?.focus();
    };
    const closePicker = (text: string | null) => {
      if (text !== null && text !== value) onChange(text);
      returnFocus.current = pageVisible;
      setPickerOpen(false);
    };
    const groups = [MATCHES_GROUP, FUZZY_GROUP]
      .map(group => ({ group, members: suggestions.filter(suggestion => groupOf(suggestion) === group) }))
      .filter(({ members }) => members.length > 0);
    // The draft's own message, so it shows while the user types and clears once the text is
    // fixed; Cancel discards it with the draft.
    const draftError = validate ? validate(draft) : fixedError;

    return (
      <Box sx={sx}>
        <TermOpener
          ref={openerFirstTermRef}
          id={id}
          label={label}
          placeholder={placeholder}
          text={value}
          firstTerm={firstTerm}
          error={!!error}
          helperText={error}
          size={size}
          onOpen={openPicker}
        />
        <TermPicker
          open={pickerOpen}
          label={label}
          placeholder={placeholder}
          inputId={`${id}-picker`}
          inputName={name}
          inputRef={pickerInputRef}
          inputValue={draft}
          onInputChange={setDraft}
          error={!!draftError}
          helperText={draftError}
          // The keyboard's done key and Done both keep what was typed.
          onEnter={() => closePicker(draft)}
          onCancel={() => closePicker(null)}
          onDone={() => closePicker(draft)}
          status={status}
        >
          {groups.map(({ group, members }) => (
            <List key={group} aria-label={group} subheader={<ListSubheader component="div">{group}</ListSubheader>} disablePadding>
              {members.map(suggestion => (
                <ListItemButton
                  key={suggestion.name}
                  // Rows with a rule between them and an arrow toward the field, so they read as
                  // things to tap; a tap fills the field with the name and closes.
                  divider
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => closePicker(suggestion.name)}
                  sx={{ minHeight: 48 }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: "primary.main" }}><NorthWestIcon fontSize="small" /></ListItemIcon>
                  <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{suggestion.name}</Typography>
                </ListItemButton>
              ))}
            </List>
          ))}
        </TermPicker>
      </Box>
    );
  }

  return (
    <Autocomplete<NameSuggestion, false, false, true>
      freeSolo
      // Enter searches what was typed unless the user arrowed onto a suggestion.
      autoHighlight={false}
      id={id}
      size={size}
      sx={sx}
      options={suggestions}
      open={open && suggestions.length > 0}
      // ArrowDown reopens the list after Escape; focus and clicks don't open it.
      onOpen={event => { if (event.type === "keydown") setOpen(true); }}
      onClose={() => setOpen(false)}
      // Never holds a value of its own: the panel's draft is the field's text, so Clear search
      // and a handoff can't be undone by a kept pick.
      value={null}
      inputValue={value}
      onInputChange={(_, text, reason) => {
        if (reason === "input") {
          onChange(text);
          setOpen(true);
        } else if (reason === "clear") {
          onChange("");
        }
      }}
      // A pick, or a string when Enter commits typed text.
      onChange={(_, picked) => {
        if (picked === null) return;
        onChange(typeof picked === "string" ? picked : picked.name);
        setOpen(false);
      }}
      onHighlightChange={(_, __, reason) => { highlightReason.current = reason; }}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement> & { defaultMuiPrevented?: boolean }) => {
        // Skips MUI's pick of the option under the mouse, so the form submits the typed text.
        if (event.key === "Enter" && highlightReason.current === "mouse") event.defaultMuiPrevented = true;
      }}
      onFocus={() => setUsed(true)}
      filterOptions={x => x}
      getOptionLabel={option => typeof option === "string" ? option : option.name}
      getOptionKey={option => typeof option === "string" ? option : option.name}
      groupBy={groupOf}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props}>
          <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>{option.name}</Typography>
        </li>
      )}
      renderGroup={params => (
        <li key={params.key}>
          <ListSubheader component="div" sx={{ top: -8, lineHeight: "32px" }}>{params.group}</ListSubheader>
          <Box component="ul" sx={{ p: 0 }}>{params.children}</Box>
        </li>
      )}
      renderInput={params => (
        <TextField
          {...params}
          inputRef={inputRef as Ref<HTMLInputElement>}
          label={label}
          placeholder={placeholder}
          name={name}
          error={!!error}
          helperText={error}
          slotProps={{ htmlInput: { ...params.inputProps, "data-first-term": firstTerm || undefined } }}
        />
      )}
    />
  );
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import {
  Autocomplete, Box, Chip, Link, List, ListItemButton, ListItemIcon, ListSubheader, TextField, Typography, useMediaQuery, useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/AddCircleOutline";
import CheckIcon from "@mui/icons-material/CheckCircle";
import { visuallyHidden } from "@mui/utils";
import { useGlobalModalActions } from "../../Context/globalModalContexts";
import { usePageVisible } from "../../Context/pageVisibility";
import { fromKeyboard } from "../ui/focus";
import useFdaLabelers from "../../hooks/useFdaLabelers";
import { MAX_LABELER_CODES } from "../../library/constants";
import { helpSectionId } from "../../library/help";
import {
  labelerCodeCount, matchLabelers, MIN_LABELER_TERM_LENGTH, normalizeLabeler, type LabelerChoice, type LabelerMatch,
} from "../../library/labelers";
import TermOpener from "./TermOpener";
import TermPicker from "./TermPicker";

/** The Searching article's section the field's notes point to. */
export const COMPANY_HELP_SECTION = helpSectionId("Finding a company's products");

/** An option: a pick, with how it matched. Picks restored from a tab have no match. */
type Option = LabelerChoice & { match?: LabelerMatch };

/**
 * The dropdown's last row, which opens the Help section instead of picking. An option, so the
 * arrow keys reach it: focus stays in the text box while the popup is open, and the popup closes
 * when focus leaves, so a link in it would be mouse-only.
 */
type HelpRow = { help: "company" | "hint" | "noMatch" };
type Row = Option | HelpRow;
const isHelpRow = (row: Row): row is HelpRow => "help" in row;

const sameChoice = (a: LabelerChoice, b: LabelerChoice) => a.name === b.name && a.codes.join() === b.codes.join();
/** The same labelers, in any order. */
const sameChoices = (a: LabelerChoice[], b: LabelerChoice[]) =>
  a.length === b.length && a.every(choice => b.some(other => sameChoice(choice, other)));

const MATCHES_GROUP = "Matches";
const FUZZY_GROUP = "Did you mean";
const HELP_GROUP = "Help";
const groupOf = (option: Option) => option.match!.tier <= 3 ? MATCHES_GROUP : FUZZY_GROUP;

const NO_MATCH = "No labelers match. Products are listed under the company that registered the NDC, which may be a subsidiary. Search by brand name to see the labeler.";
const HINT = "Not the company you meant? Search by brand name to see the labeler.";
const LOAD_FAILED = "Labelers couldn’t load. Reload the page to try again.";
const TOO_SHORT = "Type at least 2 letters of a company name.";
const TOO_MANY = "Too many labelers to search at once. Remove one to add another.";
const COMPANY_HELP = "Can’t find a company?";

type Props = {
  /** The input's id, unique on the page, and its name. */
  id: string,
  name: string,
  label: string,
  placeholder?: string,
  value: LabelerChoice[],
  onChange: (value: LabelerChoice[]) => void,
  /** The page's Include boxes, which decide the labelers offered. */
  includeOtc: boolean,
  includeWithoutPrices: boolean,
  size: "small" | "medium",
  /** Fewer chips while closed, on narrow layouts. */
  limitTags?: number,
};

/**
 * The Labeler term: a combo box of labelers matched in the browser (`matchLabelers`), typos
 * included. Only listed labelers can be picked, and the picks search by their codes. The list is
 * fetched when the field is first focused, so a restored tab shows its picks without it.
 *
 * On a phone (below `sm`, by window width) the field is a button that opens a full-screen picker
 * (`TermPicker`), since the keyboard leaves a dropdown no room. The picker edits a copy of the
 * picks; Done applies them in one change.
 */
export default function LabelerField({ id, name, label, placeholder, value, onChange, includeOtc, includeWithoutPrices, size, limitTags }: Props) {
  const { openHelp } = useGlobalModalActions();
  const pageVisible = usePageVisible();
  const phone = useMediaQuery(useTheme().breakpoints.down("sm"), { noSsr: true });
  const [used, setUsed] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const { index, isLoading, isError } = useFdaLabelers(used);

  // The phone picker's own copy of the picks, applied by Done.
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState<LabelerChoice[]>([]);
  const openerRef = useRef<HTMLButtonElement>(null);
  const pickerInputRef = useRef<HTMLInputElement>(null);
  // Leaving phone mode (a phone turned to landscape) unmounts the picker: drop its edits there, so
  // coming back doesn't reopen them without a tap. Set during render, before anything uses them.
  if (!phone && pickerOpen) {
    setPickerOpen(false);
    setInputValue("");
  }
  const picks = pickerOpen ? draft : value;
  // Back where the user started once the picker has closed, unless the page went out of sight.
  // After the commit, not in a frame: a close from browser Back renders later than a tap's, and
  // focus moved while the dialog's focus trap is still mounted would be pulled back and lost.
  const returnFocus = useRef(false);
  // Whether the help row is highlighted by the mouse resting on it: Enter then leaves it alone,
  // as it would a link the pointer is over. Arrow keys and clicks still open Help.
  const helpUnderMouse = useRef(false);
  useEffect(() => {
    if (pickerOpen || !returnFocus.current) return;
    returnFocus.current = false;
    openerRef.current?.focus({ preventScroll: true });
  }, [pickerOpen]);

  const result = useMemo(
    () => index ? matchLabelers(index, inputValue, { includeOtc, includeWithoutPrices }) : null,
    [index, inputValue, includeOtc, includeWithoutPrices],
  );
  const options: Option[] = useMemo(() => (result?.matches ?? [])
    .map(match => ({ name: match.group.name, codes: match.group.codes, match })), [result]);

  // An option that would take the search past the code limit can't be picked.
  const pickedCodes = labelerCodeCount(picks);
  const isPicked = (option: Option) => picks.some(choice => sameChoice(choice, option));
  const wouldPassLimit = (option: Option) => !isPicked(option) && labelerCodeCount([...picks, option]) > MAX_LABELER_CODES;
  const anyBlocked = options.some(wouldPassLimit) || pickedCodes >= MAX_LABELER_CODES && normalizeLabeler(inputValue).length >= MIN_LABELER_TERM_LENGTH;
  // Matches, but none where a word starts with the term: the company may be listed under another name.
  const showHint = !!result && result.matches.length > 0 && !result.wordStart;

  const openCompanyHelp = () => openHelp("searching", { section: COMPANY_HELP_SECTION });
  const learnMore = (
    <Link
      component="button"
      type="button"
      // Keeps focus in the field, so the list doesn't close (or the keyboard) before the click.
      onMouseDown={event => event.preventDefault()}
      onClick={openCompanyHelp}
    >
      Learn more
    </Link>
  );

  const typedEnough = normalizeLabeler(inputValue).length >= MIN_LABELER_TERM_LENGTH;
  const noMatch = !!result && typedEnough && result.matches.length === 0;
  const noOptionsText = isError ? LOAD_FAILED
    : !typedEnough ? TOO_SHORT
    : <>{NO_MATCH} {learnMore}</>;
  // Help on finding a company, only with matches (the hint's wording replaces the question when it
  // applies) or with none: never while too little is typed, loading, or after a failed load.
  const helpRow: HelpRow | null = isError ? null
    : options.length > 0 ? { help: showHint ? "hint" : "company" }
    : noMatch ? { help: "noMatch" }
    : null;
  // The popup's notes aren't read out (the combo box announces options only), so the status
  // line under the field says them too, hidden from sight since the popup shows them.
  const spokenNote = inputValue === "" ? ""
    : isError ? LOAD_FAILED
    : noMatch ? NO_MATCH
    : showHint ? HINT
    : "";

  if (phone) {
    const openPicker = () => {
      setUsed(true);
      // Mounted and focused within the tap, or iOS won't open the keyboard.
      flushSync(() => {
        setDraft(value);
        setInputValue("");
        setPickerOpen(true);
      });
      pickerInputRef.current?.focus();
    };
    const closePicker = (apply: boolean) => {
      if (apply && !sameChoices(draft, value)) onChange(draft);
      returnFocus.current = pageVisible;
      setPickerOpen(false);
      setInputValue("");
    };
    // A pick from the keyboard (Tab to a row, Enter) removes the focused row with the text:
    // back to the text box, so the user can keep typing. A tap never left it.
    const keepTyping = () => {
      if (document.activeElement !== pickerInputRef.current) pickerInputRef.current?.focus();
    };
    const toggle = (option: Option) => {
      setDraft(current => isPicked(option)
        ? current.filter(choice => !sameChoice(choice, option))
        : [...current, { name: option.name, codes: option.codes }]);
      setInputValue("");
    };
    const top = options.find(option => !wouldPassLimit(option));
    const groups = [MATCHES_GROUP, FUZZY_GROUP]
      .map(group => ({ group, members: options.filter(option => groupOf(option) === group) }))
      .filter(({ members }) => members.length > 0);
    const pickerNote = isLoading && used ? "Loading labelers…"
      : options.length === 0 ? noOptionsText
      : null;
    const status = [
      anyBlocked ? TOO_MANY : "",
      typedEnough && options.length > 0 ? `${options.length} ${options.length === 1 ? "labeler" : "labelers"}.` : "",
      spokenNote,
    ].filter(Boolean).join(" ");

    return (
      <Box sx={{ minWidth: 0 }}>
        <TermOpener ref={openerRef} id={id} label={label} placeholder={placeholder} onOpen={openPicker} values={value.map(choice => choice.name)} limitTags={limitTags} size={size} />
        <TermPicker
          open={pickerOpen}
          label={label}
          placeholder={draft.length === 0 ? placeholder : undefined}
          inputId={`${id}-picker`}
          inputName={name}
          inputRef={pickerInputRef}
          inputValue={inputValue}
          onInputChange={setInputValue}
          // The keyboard's done key picks the top match, as Enter does in the dropdown.
          onEnter={() => { if (top && typedEnough) toggle(top); }}
          onCancel={() => closePicker(false)}
          onDone={() => closePicker(true)}
          header={draft.length > 0 && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, pt: 1.5 }}>
              {draft.map(choice => (
                <Chip
                  key={choice.codes.join()}
                  label={choice.name}
                  onDelete={() => {
                    setDraft(current => current.filter(other => !sameChoice(other, choice)));
                    keepTyping();
                  }}
                  // The chip's delete button keeps focus in the text box, and the keyboard up.
                  onMouseDown={event => event.preventDefault()}
                  sx={{ height: 44, borderRadius: 22, maxWidth: "100%" }}
                />
              ))}
            </Box>
          )}
          footer={(
            <Box sx={{ px: 2, pb: 2 }}>
              {anyBlocked && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{TOO_MANY}</Typography>}
              {pickerNote && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{pickerNote}</Typography>}
              {helpRow?.help === "hint" && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{HINT} {learnMore}</Typography>}
              {helpRow?.help === "company" && (
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  onMouseDown={event => event.preventDefault()}
                  onClick={openCompanyHelp}
                  sx={{ display: "block", textAlign: "left", minHeight: 44 }}
                >
                  {COMPANY_HELP}
                </Link>
              )}
            </Box>
          )}
          status={status}
        >
          {groups.map(({ group, members }) => (
            <List key={group} aria-label={group} subheader={<ListSubheader component="div">{group}</ListSubheader>} disablePadding>
              {members.map(option => (
                <ListItemButton
                  key={option.codes.join()}
                  selected={isPicked(option)}
                  aria-pressed={isPicked(option)}
                  disabled={wouldPassLimit(option)}
                  // Picking keeps focus in the text box, so the keyboard stays up for the next one.
                  onMouseDown={event => event.preventDefault()}
                  onClick={event => {
                    toggle(option);
                    if (fromKeyboard(event)) keepTyping();
                  }}
                  // Rows with a rule between them and an add or picked icon, so they read as things to tap.
                  divider
                  sx={{ minHeight: 48 }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: "primary.main" }}>
                    {isPicked(option) ? <CheckIcon fontSize="small" /> : <AddIcon fontSize="small" />}
                  </ListItemIcon>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2">{option.name}</Typography>
                    {option.match?.listedAs && <Typography variant="caption" color="text.secondary">Listed as {option.match.listedAs}</Typography>}
                  </Box>
                </ListItemButton>
              ))}
            </List>
          ))}
        </TermPicker>
      </Box>
    );
  }

  const rows: Row[] = helpRow ? [...options, helpRow] : options;
  // The help row must never be what Enter picks without the arrow keys.
  const anyPickable = options.some(option => !wouldPassLimit(option));
  const helpText = (row: HelpRow) => row.help === "company" ? COMPANY_HELP : row.help === "hint" ? HINT : NO_MATCH;

  return (
    <Box sx={{ minWidth: 0 }}>
      <Autocomplete<Row, true, false, false>
        multiple
        // Enter picks the top match while the list is open, and searches once it's closed.
        autoHighlight={anyPickable}
        id={id}
        size={size}
        limitTags={limitTags}
        options={rows}
        value={value}
        onChange={(_, picks, __, details) => {
          if (details && isHelpRow(details.option)) {
            openCompanyHelp();
            return;
          }
          onChange(picks.filter((row): row is Option => !isHelpRow(row)).map(({ name, codes }) => ({ name, codes })));
        }}
        inputValue={inputValue}
        // Picking clears the text, the help row included; so does leaving the field (`clearOnBlur`),
        // so unpicked text never waits silently.
        onInputChange={(_, text) => setInputValue(text)}
        onHighlightChange={(_, row, reason) => { helpUnderMouse.current = !!row && isHelpRow(row) && reason === "mouse"; }}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement> & { defaultMuiPrevented?: boolean }) => {
          if (event.key === "Enter" && helpUnderMouse.current) event.defaultMuiPrevented = true;
        }}
        onFocus={() => setUsed(true)}
        filterOptions={x => x}
        isOptionEqualToValue={(row, choice) => !isHelpRow(row) && !isHelpRow(choice) && sameChoice(row, choice)}
        getOptionLabel={row => isHelpRow(row) ? helpText(row) : row.name}
        getOptionKey={row => isHelpRow(row) ? `help-${row.help}` : row.codes.join()}
        getOptionDisabled={row => !isHelpRow(row) && wouldPassLimit(row)}
        groupBy={row => isHelpRow(row) ? HELP_GROUP : groupOf(row)}
        loading={isLoading}
        loadingText="Loading labelers…"
        noOptionsText={noOptionsText}
        renderOption={({ key, ...props }, row) => isHelpRow(row) ? (
          <li key={key} {...props}>
            {row.help === "company" ? (
              <Typography variant="body2" color="primary">{COMPANY_HELP}</Typography>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {helpText(row)}
                {" "}
                <Box component="span" sx={{ color: "primary.main", textDecoration: "underline" }}>Learn more</Box>
              </Typography>
            )}
          </li>
        ) : (
          <li key={key} {...props}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2">{row.name}</Typography>
              {row.match?.listedAs && <Typography variant="caption" color="text.secondary">Listed as {row.match.listedAs}</Typography>}
            </Box>
          </li>
        )}
        renderGroup={params => params.group === HELP_GROUP ? (
          <li key={params.key}>
            <Box component="ul" sx={{ p: 0, borderTop: options.length > 0 ? 1 : 0, borderColor: "divider" }}>{params.children}</Box>
          </li>
        ) : (
          <li key={params.key}>
            <ListSubheader component="div" sx={{ top: -8, lineHeight: "32px" }}>{params.group}</ListSubheader>
            <Box component="ul" sx={{ p: 0 }}>{params.children}</Box>
          </li>
        )}
        renderInput={params => (
          <TextField
            {...params}
            label={label}
            placeholder={value.length === 0 ? placeholder : undefined}
            name={name}
          />
        )}
      />
      {/* Always mounted, so a screen reader hears the line when it appears. */}
      <Typography role="status" variant="caption" color="text.secondary" sx={{ display: "block" }}>
        {anyBlocked ? TOO_MANY : ""}
        <Box component="span" sx={visuallyHidden}>{spokenNote}</Box>
      </Typography>
    </Box>
  );
}

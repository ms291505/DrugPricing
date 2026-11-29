import { useEffect, useMemo, useRef, useState } from "react";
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

const sameChoice = (a: LabelerChoice, b: LabelerChoice) => a.name === b.name && a.codes.join() === b.codes.join();
/** The same labelers, in any order. */
const sameChoices = (a: LabelerChoice[], b: LabelerChoice[]) =>
  a.length === b.length && a.every(choice => b.some(other => sameChoice(choice, other)));

const MATCHES_GROUP = "Matches";
const FUZZY_GROUP = "Did you mean";
const groupOf = (option: Option) => option.match!.tier <= 3 ? MATCHES_GROUP : FUZZY_GROUP;

const NO_MATCH = "No labelers match. Products are listed under the company that registered the NDC, which may be a subsidiary. Search by brand name to see the labeler.";
const HINT = "Not the company you meant? Search by brand name to see the labeler.";
const LOAD_FAILED = "Labelers couldn’t load. Reload the page to try again.";
const TOO_SHORT = "Type at least 2 letters of a company name.";
const TOO_MANY = "Too many labelers to search at once. Remove one to add another.";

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
  /** The Help link's least height: 24px, 44 on narrow layouts. */
  minTarget?: number,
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
export default function LabelerField({ id, name, label, placeholder, value, onChange, includeOtc, includeWithoutPrices, size, limitTags, minTarget = 24 }: Props) {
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
  const lastGroup = options.some(option => option.match!.tier === 4) ? FUZZY_GROUP : MATCHES_GROUP;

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
  const noOptionsText = isError ? LOAD_FAILED
    : !typedEnough ? TOO_SHORT
    : <>{NO_MATCH} {learnMore}</>;
  // The popup's notes aren't read out (the combo box announces options only), so the status
  // line under the field says them too, hidden from sight since the popup shows them.
  const spokenNote = inputValue === "" ? ""
    : isError ? LOAD_FAILED
    : result && typedEnough && result.matches.length === 0 ? NO_MATCH
    : showHint ? HINT
    : "";

  const companyHelp = (
    // In the tab order after the field, for keyboards: the popup's Learn more closes with it.
    <Link
      component="button"
      type="button"
      variant="caption"
      onMouseDown={event => event.preventDefault()}
      onClick={openCompanyHelp}
      sx={{ display: "block", textAlign: "left", minHeight: minTarget }}
    >
      Can’t find a company?
    </Link>
  );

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
        {companyHelp}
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
              {showHint && <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{HINT} {learnMore}</Typography>}
              <Link
                component="button"
                type="button"
                variant="body2"
                onMouseDown={event => event.preventDefault()}
                onClick={openCompanyHelp}
                sx={{ display: "block", textAlign: "left", minHeight: 44 }}
              >
                Can’t find a company?
              </Link>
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

  return (
    <Box sx={{ minWidth: 0 }}>
      <Autocomplete<Option, true, false, false>
        multiple
        // Enter picks the top match while the list is open, and searches once it's closed.
        autoHighlight
        id={id}
        size={size}
        limitTags={limitTags}
        options={options}
        value={value}
        onChange={(_, picks) => onChange(picks.map(({ name, codes }) => ({ name, codes })))}
        inputValue={inputValue}
        // Picking clears the text; so does leaving the field (`clearOnBlur`), so unpicked text never waits silently.
        onInputChange={(_, text) => setInputValue(text)}
        onFocus={() => setUsed(true)}
        filterOptions={x => x}
        isOptionEqualToValue={sameChoice}
        getOptionLabel={option => option.name}
        getOptionKey={option => option.codes.join()}
        getOptionDisabled={wouldPassLimit}
        groupBy={groupOf}
        loading={isLoading}
        loadingText="Loading labelers…"
        noOptionsText={noOptionsText}
        renderOption={({ key, ...props }, option) => (
          <li key={key} {...props}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2">{option.name}</Typography>
              {option.match?.listedAs && <Typography variant="caption" color="text.secondary">Listed as {option.match.listedAs}</Typography>}
            </Box>
          </li>
        )}
        renderGroup={params => (
          <li key={params.key}>
            <ListSubheader component="div" sx={{ top: -8, lineHeight: "32px" }}>{params.group}</ListSubheader>
            <Box component="ul" sx={{ p: 0 }}>{params.children}</Box>
            {/* Not an option: arrow keys move between options only, and it isn't read as one. */}
            {showHint && params.group === lastGroup && (
              <Typography role="presentation" variant="body2" color="text.secondary" sx={{ px: 2, py: 1, borderTop: 1, borderColor: "divider" }}>
                {HINT} {learnMore}
              </Typography>
            )}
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
      {companyHelp}
    </Box>
  );
}

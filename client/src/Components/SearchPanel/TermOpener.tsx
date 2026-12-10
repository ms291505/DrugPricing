import { Box, Chip, TextField, Typography, type InputBaseComponentProps } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import type { FocusEventHandler, Ref } from "react";

type ButtonProps = InputBaseComponentProps & {
  values: string[],
  text?: string,
  limitTags?: number,
  onOpen: () => void,
  "data-first-term"?: boolean,
};

/**
 * The outlined input's own element, as a button: it keeps the field's border, label and focus
 * ring, and a tap opens the picker without focusing a text box behind it.
 */
function OpenerButton({
  ref, className, style, id, onFocus, onBlur, values, text, limitTags, onOpen, "aria-label": ariaLabel, "data-first-term": firstTerm,
  "aria-describedby": describedBy, "aria-invalid": invalid,
}: ButtonProps & { ref?: Ref<HTMLButtonElement> }) {
  const shown = limitTags === undefined ? values : values.slice(0, limitTags);
  const more = values.length - shown.length;
  return (
    <button
      ref={ref}
      type="button"
      id={id}
      className={className}
      style={style}
      aria-haspopup="dialog"
      aria-label={ariaLabel}
      // MUI links the helper text, such as a term's message, to the input it renders.
      aria-describedby={describedBy}
      aria-invalid={invalid}
      data-first-term={firstTerm}
      // InputBase's handlers, which only read the event's type, drive the focused outline.
      onFocus={onFocus as unknown as FocusEventHandler<HTMLButtonElement>}
      onBlur={onBlur as unknown as FocusEventHandler<HTMLButtonElement>}
      onClick={onOpen}
    >
      {text !== undefined ? (
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</Box>
      ) : (
        <Box component="span" sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, flex: 1, minWidth: 0 }}>
          {shown.map(value => <Chip key={value} component="span" size="small" label={value} sx={{ maxWidth: "100%" }} />)}
          {more > 0 && <Typography component="span" variant="body2" sx={{ alignSelf: "center" }}>+{more}</Typography>}
        </Box>
      )}
      <ArrowDropDownIcon sx={{ color: "action.active", height: "1.4375em" }} />
    </button>
  );
}

type Props = {
  ref?: Ref<HTMLButtonElement>,
  /** The button's id; the field's label points to it. */
  id: string,
  label: string,
  placeholder?: string,
  /** What a chip field holds: chips, or nothing for the label alone. */
  values?: string[],
  /** What a text field holds, shown as typed. Set for a text field instead of `values`. */
  text?: string,
  /** The panel's first term: Clear search and a new tab focus it (`data-first-term`). */
  firstTerm?: boolean,
  error?: boolean,
  helperText?: string,
  limitTags?: number,
  size: "small" | "medium",
  onOpen: () => void,
};

/**
 * A term field on a phone: it looks like the field and opens its `TermPicker`
 * (`aria-haspopup="dialog"`). Its name is the label and what it holds, since the chips inside a
 * button aren't read on their own.
 */
export default function TermOpener({ ref, id, label, placeholder, values = [], text, firstTerm, error, helperText, limitTags, size, onOpen }: Props) {
  const shown = text !== undefined ? (text === "" ? [] : [text]) : values;
  return (
    <TextField
      fullWidth
      size={size}
      id={id}
      label={label}
      // The label sits on the border once the field holds something, as a typed field's does.
      value={shown.join(", ")}
      placeholder={placeholder}
      error={error}
      helperText={helperText}
      slotProps={{
        inputLabel: { shrink: shown.length > 0 },
        input: {
          inputComponent: OpenerButton as never,
          inputRef: ref,
          // A touch target, as tall as a small field allows and no less than 44px.
          sx: { minHeight: 44 },
        },
        htmlInput: {
          values, text, limitTags, onOpen,
          "data-first-term": firstTerm || undefined,
          "aria-label": shown.length > 0 ? `${label}: ${shown.join(", ")}` : label,
          // A button, not a text box: the chips set its height, and it reads as one control.
          style: {
            height: values.length > 0 && text === undefined ? "auto" : "1.4375em", minHeight: "1.4375em", margin: 0, appearance: "none",
            display: "flex", alignItems: "center", gap: 4, textAlign: "left", lineHeight: "inherit",
            cursor: "pointer", color: "inherit", font: "inherit", background: "none",
          },
        },
      }}
    />
  );
}

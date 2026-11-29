import { Box, Chip, TextField, Typography, type InputBaseComponentProps } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import type { FocusEventHandler, Ref } from "react";

type ButtonProps = InputBaseComponentProps & {
  values: string[],
  limitTags?: number,
  onOpen: () => void,
};

/**
 * The outlined input's own element, as a button: it keeps the field's border, label and focus
 * ring, and a tap opens the picker without focusing a text box behind it.
 */
function OpenerButton({ ref, className, style, id, onFocus, onBlur, values, limitTags, onOpen, "aria-label": ariaLabel }: ButtonProps & { ref?: Ref<HTMLButtonElement> }) {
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
      // InputBase's handlers, which only read the event's type, drive the focused outline.
      onFocus={onFocus as unknown as FocusEventHandler<HTMLButtonElement>}
      onBlur={onBlur as unknown as FocusEventHandler<HTMLButtonElement>}
      onClick={onOpen}
    >
      <Box component="span" sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, flex: 1, minWidth: 0 }}>
        {shown.map(value => <Chip key={value} component="span" size="small" label={value} sx={{ maxWidth: "100%" }} />)}
        {more > 0 && <Typography component="span" variant="body2" sx={{ alignSelf: "center" }}>+{more}</Typography>}
      </Box>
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
  /** What the field holds: chips, or nothing for the label alone. */
  values: string[],
  limitTags?: number,
  size: "small" | "medium",
  onOpen: () => void,
};

/**
 * A term field on a phone: it looks like the field and opens its `TermPicker`
 * (`aria-haspopup="dialog"`). Its name is the label and what it holds, since the chips inside a
 * button aren't read on their own.
 */
export default function TermOpener({ ref, id, label, placeholder, values, limitTags, size, onOpen }: Props) {
  return (
    <TextField
      fullWidth
      size={size}
      id={id}
      label={label}
      // The label sits on the border once the field holds something, as a typed field's does.
      value={values.join(", ")}
      placeholder={placeholder}
      slotProps={{
        inputLabel: { shrink: values.length > 0 },
        input: {
          inputComponent: OpenerButton as never,
          inputRef: ref,
          // A touch target, as tall as a small field allows and no less than 44px.
          sx: { minHeight: 44 },
        },
        htmlInput: {
          values, limitTags, onOpen,
          "aria-label": values.length > 0 ? `${label}: ${values.join(", ")}` : label,
          // A button, not a text box: the chips set its height, and it reads as one control.
          style: {
            height: values.length > 0 ? "auto" : "1.4375em", minHeight: "1.4375em", margin: 0, appearance: "none",
            display: "flex", alignItems: "center", gap: 4, textAlign: "left", lineHeight: "inherit",
            cursor: "pointer", color: "inherit", font: "inherit", background: "none",
          },
        },
      }}
    />
  );
}

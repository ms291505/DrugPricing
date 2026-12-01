# Results report: Show and Pin

The status line under the results toolbar (`client/src/Components/ResultsSection/ResultsReport.tsx`) reads "Added a line chart of 8 NDCs." followed by Show and Pin. Two things go wrong with it. Show and Pin sit far apart because MUI text buttons have a 64px minimum width, so a short label like "Pin" is centered in empty space that, together with the 8px `columnGap`, looks like a deliberate gap. And on an iPhone 14 (390px wide) Pin wraps to the next line by itself, because the message, Show, and Pin are three separate items in one wrapping flex row and each wraps on its own. The buttons' uppercase teal against the grey message, with that much padding between them, also keeps the row from reading as one unit.

The fix keeps the row's current weight and makes it read as one line: the two actions become a single group that wraps as a whole, and they're tightened to sit beside the message. One PR to `dev`, client only. Skills: `accessibility`.

## Changes

1. **Group the actions.** Wrap Show and Pin in one inline-flex `Box` with `flexWrap: "nowrap"`, so the outer row has two items: the message and the action group. When the group doesn't fit after the message, both buttons move to the next line together. Keep the outer row's `flexWrap: "wrap"` and its `columnGap` between the message and the group. Render the group only when `target` exists, so an empty report still takes no space.
2. **Size the buttons to their labels.** In both buttons, drop MUI's 64px minimum (`minWidth: 0`) and reduce the horizontal padding so each button is roughly as wide as its label. On the narrow tier (`compact`), keep `minHeight: 44` and add `minWidth: 44`. The accessibility skill asks for 44px targets on narrow layouts, and "Pin" plus small padding is narrower than that. Keep the default uppercase button text, which every other button in the app uses.
3. **Join them with a separator.** Put a thin `·` between Show and Pin in `text.secondary`, `aria-hidden`, with a small gap on each side, so the row reads as "Added a line chart of 8 NDCs. SHOW · PIN". Show only the separator when Pin is shown: a scan report has Show alone.
4. **Keep Pin from changing width.** Pin's label changes as you use it ("Pin", "Pin both charts", "Pin 3 charts", then "Pinned"). If the button grows from "Pin" to "Pinned" after a press, the group can wrap and the row jumps. Reserve the width of the wider of the current label and "Pinned": stack the visible label and a visually hidden, `aria-hidden` copy of "Pinned" in one grid cell, so the button takes the larger width with no pixel value to tune. Leave the accessible names as they are.
5. **Align a wrapped group with the message.** When the group wraps, the first button's left padding indents its text past the message's left edge. Give the group a negative left margin equal to that padding so "SHOW" lines up under "Added". Check that this doesn't push the button's target or focus ring past the results card's edge on the narrow tier, where the row has `px: 1`.
6. **Update the docs.** In `client/RESULTS.md`, in the paragraph that says the report has Pin beside Show, add that the two wrap together as one group. The component's doc comment in `ResultsReport.tsx` gets the same note.

## Checks

- Lint, tests, and the production build. There are no tests for `ResultsReport`, and this is a layout change, so there's no new unit test.
- In the browser pane at 390px wide (iPhone 14) and at desktop width, using a NADAC search, then a FDA search:
  - A one-unit line chart: Show and Pin sit on the message's line or wrap together, never apart.
  - A chart whose rows have two pricing units, which gives the long message ("…one card for each of its 2 pricing units.") and "Pin both charts".
  - Press Pin: the label becomes "Pinned" and the row doesn't reflow. Unpin from the card and check that Pin comes back at the same width.
  - A price-change scan report: Show alone, no separator.
  - Keyboard: Tab reaches Show then Pin, focus rings aren't clipped, and focus stays on Pinned after Pin.
- Safari in the iOS Simulator on a 390pt-wide device (iPhone 16e) in portrait and landscape, in both themes. Confirm the 44px targets with taps on Show and Pin.

---
name: theme
description: Use when adding, changing, or reviewing a color, a palette role, chart series colors, rise or drop colors, corner radius, the light or dark theme, or a retheme of the client (client/src/theme.ts), or when a component needs a color it doesn't have.
---

# Theme

`client/src/theme.ts` is the only place a color is written. ESLint rejects hex, `rgb()`/`hsl()`,
and named colors anywhere else in `src/` (tests are exempt).

## Rules

- **Name each color once** in `COLORS`, then map it to an MUI role in `darkTheme` and
  `lightTheme`. Roles follow when a color changes.
- **Components use roles only:** `"text.secondary"` in `sx`, and `theme.palette.divider` in code
  through `useTheme`. Never import `theme` into a component.
- **Two custom roles** sit beside MUI's: `palette.chart` (`series`, `rise`, `drop`) and
  `palette.inverse` (light surfaces on the dark theme: the tab button and `HtmlTooltip`). A
  component that needs a color with a new job gets a new role, not a reused one.
- **Two themes:** `darkTheme` (the app's own) and `lightTheme` (MUI's default plus the custom
  roles), picked by the `colorMode` setting (`THEMES`, applied in `App.tsx`). Every role exists in
  both.
- **Pinned charts store their series colors.** `ChartItemBody` redraws a stored color in the same
  slot of the current palette (`themedSeriesColor`), so a pin follows the mode. Changing a
  palette's colors orphans old pins' colors; if that matters, remap them on load in `persist.ts`'s
  per-field validation.
- **Series colors are color-blind safe** and each is at least 3:1 against the card, in both themes.
  How series get their slots is in [client/CHARTS.md](../../../client/CHARTS.md#colors).
- **Corners come from `BORDER_RADIUS`** (`shape.borderRadius`; `sx` `borderRadius: 1` is one
  unit). Don't write a pixel radius.

## Retheming

Follow the steps in the comment at the top of `theme.ts`: edit `COLORS`, remap a role only when a
color's job changes, then run the tests.

## Checks

- `npm run lint` in `client/` (rejects colors outside `theme.ts`) and `npm test`
  (`chartPalette.test.ts` checks chart contrast against the cards in both modes).
- Contrast for new text colors (4.5:1, or 3:1 for large text and UI parts) in both themes.
- In the browser, switch Settings' color mode and look at a pinned chart in each theme.

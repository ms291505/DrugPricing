import { createTheme, type Theme, type ThemeOptions } from '@mui/material/styles';
import { FAB } from './library/constants';
import type { ColorMode } from './library/settings';

/*
 * The app's theme, and the only file that names a color: ESLint rejects color literals anywhere
 * else in `src/` (`eslint.config.js`). Components read roles from the theme (`"text.secondary"`
 * in `sx`, `theme.palette.divider` in code), never a hex value. To change the look:
 *
 * 1. Edit `COLORS`. Roles follow, since each is set from a named color below.
 * 2. If a color's job changes (a new accent, say), remap the role in `darkTheme` or `lightTheme`.
 * 3. `npm test`: `chartPalette.test.ts` checks chart contrast against the cards, in both modes.
 *
 * There are two themes, picked in Settings (`colorMode`): the app's own dark theme, and MUI's
 * default light theme with grey surfaces, a teal primary, flat bordered cards, and the custom
 * roles (`chart`, `inverse`, `dialogBackdrop`).
 *
 * Pinned charts store their series colors. A stored color from either palette is drawn in the
 * same slot of the current one (`themedSeriesColor`), so a pin follows the mode; a color from an
 * older palette is drawn as stored. Changing a palette's colors therefore orphans old pins' colors:
 * if that matters, remap them once on load, in `persist.ts`'s per-field validation.
 */

/** Chart colors: one per series slot, plus the outline of a price change callout. */
type ChartPalette = { series: string[], rise: string, drop: string };

/**
 * A light surface with dark text on the dark theme: `main` for the tab button, `light` and
 * `border` for explanation tooltips (`HtmlTooltip`).
 */
type InversePalette = { main: string, light: string, border: string, contrastText: string };

declare module '@mui/material/styles' {
  interface Palette {
    chart: ChartPalette;
    inverse: InversePalette;
    /**
     * The backdrop behind dialogs. Their paper uses the cards' `background.paper`, which
     * chart colors are checked against; in dark mode it needs a deeper backdrop to stand apart.
     */
    dialogBackdrop: string;
  }
  interface PaletteOptions {
    chart?: ChartPalette;
    inverse?: InversePalette;
    dialogBackdrop?: string;
  }
}

/**
 * Corner radius in px for cards, dialogs, buttons and inputs (`shape.borderRadius`). `sx`
 * `borderRadius: 1` is one of these; components read `theme.shape.borderRadius`, not this.
 */
const BORDER_RADIUS = 4;

/**
 * Every color in the app but the chart series (`CHART_SERIES_COLORS`,
 * `LIGHT_CHART_SERIES_COLORS`), named for how it looks. Only the two themes below read these.
 */
const COLORS = {
  cyan: "#3cbcd7",
  indigo: "#5568ca",
  green: "#61d19c",
  yellow: "#f2f53d",
  orange: "#e6a04c",
  blue: "#52a0e0",
  teal: "#17687a",
  black: "#000000",
  white: "#ffffff",
  charcoal: "#1e2628",
  slate: "#242d2e",
  slateLine: "#3b4649",
  mist: "#e9eced",
  fog: "#a2afb2",
  silver: "#cdcdcd",
  paleLilac: "#f5f5f9",
  lilacGrey: "#dadde9",
  inkOnLight: "rgba(0, 0, 0, 0.87)",
  deepShade: "rgba(0, 0, 0, 0.7)",
  // Light mode. The greys, red and green are MUI's own (`grey[50]`, `grey[200]`, `grey[600]`,
  // `grey[800]`, and its default light `error` and `success`), kept so it still looks like MUI.
  offWhite: "#fafafa",
  paleGrey: "#eeeeee",
  midGrey: "#757575",
  graphite: "#424242",
  red: "#d32f2f",
  forestGreen: "#2e7d32",
  // MUI's `orange[900]` (its default light `warning.dark`): its `warning.main` is under 3:1 on the cards.
  burntOrange: "#e65100",
  // MUI's default backdrop.
  shade: "rgba(0, 0, 0, 0.5)",
};

/**
 * Dark mode chart series colors: Okabe-Ito (color-blind safe), lightened where needed and
 * extended to 10. Each is at least 3:1 against `background.paper`; `chartPalette.test.ts`
 * checks it.
 */
export const CHART_SERIES_COLORS = [
  "#56B4E9", // sky blue
  "#E69F00", // orange
  "#2BB58F", // bluish green
  "#CC79A7", // reddish purple
  "#F0E442", // yellow
  "#D55E00", // vermillion
  "#B39DDB", // lavender
  "#A6D854", // light green
  "#E5C494", // tan
  "#4F9BE0", // blue
];

/**
 * Light mode chart series colors: the same hues slot for slot, darkened to at least 3:1 against
 * `background.paper`.
 */
export const LIGHT_CHART_SERIES_COLORS = [
  "#0072B2", // blue
  "#B86E00", // orange
  "#00866B", // bluish green
  "#B5508F", // reddish purple
  "#8C7E00", // olive
  "#C24E00", // vermillion
  "#7B5EC0", // purple
  "#4E8A1F", // green
  "#91693B", // brown
  "#2F5FB8", // blue
];

/**
 * The fixed app bar's height (MUI's `Toolbar`, taller from `sm`) and the FABs' reach from the
 * bottom (shown below `md`, as `useMobile`), plus a gap: scrolling a focused control into view
 * keeps it clear of both (WCAG 2.4.11).
 */
const APP_BAR_SCROLL_PADDING = { xs: 56 + 8, sm: 64 + 8 };
const PHONE_FAB_SCROLL_PADDING = FAB.bottom + FAB.height + 8;

/** How high surfaces sit (MUI's `elevation`). In dark mode, a higher surface is drawn lighter. */
const ELEVATION = {
  /** The highest in-page surface (the app bar's); light mode draws these flat, with a border. */
  maxFlat: 4,
  /**
   * Anything that floats over the page: popovers (the custom dates), menus, and, in dark mode,
   * Autocomplete dropdowns. Lighter than the cards, so a dropdown stands apart from the panel.
   */
  floating: 8,
};

/** Shared by both modes: everything but the palette. */
const SHARED_OPTIONS: ThemeOptions = {
  "components": {
    "MuiPopover": { "defaultProps": { "slotProps": { "paper": { "elevation": ELEVATION.floating } } } },
    "MuiDialog": {
      "styleOverrides": {
        "paper": { backgroundImage: "none" },
        "backdrop": ({ theme }) => ({ backgroundColor: theme.palette.dialogBackdrop }),
      },
    },
    "MuiCssBaseline": {
      "styleOverrides": theme => ({
        html: {
          scrollPaddingTop: APP_BAR_SCROLL_PADDING.xs,
          scrollPaddingBottom: PHONE_FAB_SCROLL_PADDING,
          [theme.breakpoints.up("sm")]: { scrollPaddingTop: APP_BAR_SCROLL_PADDING.sm },
          [theme.breakpoints.up("md")]: { scrollPaddingBottom: 0 },
        },
      }),
    },
  },
  "spacing": 8,
  "shape": {
    "borderRadius": BORDER_RADIUS
  },
  "typography": {
    "fontFamily": "\"DM Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
  },
};

export const darkTheme = createTheme({
  ...SHARED_OPTIONS,
  "palette": {
    "mode": "dark",
    "primary": {
      "main": COLORS.cyan,
      "contrastText": COLORS.black
    },
    "secondary": {
      "main": COLORS.indigo,
      "contrastText": COLORS.white
    },
    "success": {
      "main": COLORS.green,
      "contrastText": COLORS.black
    },
    "warning": {
      "main": COLORS.yellow,
      "contrastText": COLORS.black
    },
    "error": {
      "main": COLORS.orange,
      "contrastText": COLORS.black
    },
    "info": {
      "main": COLORS.blue,
      "contrastText": COLORS.black
    },
    "background": {
      "default": COLORS.charcoal,
      "paper": COLORS.slate
    },
    "text": {
      "primary": COLORS.mist,
      "secondary": COLORS.fog
    },
    "divider": COLORS.slateLine,
    "inverse": {
      "main": COLORS.silver,
      "light": COLORS.paleLilac,
      "border": COLORS.lilacGrey,
      "contrastText": COLORS.inkOnLight
    },
    "chart": { "series": CHART_SERIES_COLORS, "rise": COLORS.orange, "drop": COLORS.green },
    "dialogBackdrop": COLORS.deepShade,
  },
  "components": {
    ...SHARED_OPTIONS.components,
    // MUI's default dropdown sits at the cards' elevation, so it was drawn the panel's color.
    "MuiAutocomplete": {
      "defaultProps": { "slotProps": { "paper": { "elevation": ELEVATION.floating } } },
      "styleOverrides": {
        // Sticky group headings paint `background.paper`; add the dropdown's lighter overlay.
        "paper": { "& .MuiListSubheader-root": { backgroundImage: "var(--Paper-overlay)" } },
      },
    },
  },
});

/** MUI's default light palette, for now, on grey surfaces. */
export const lightTheme = createTheme({
  ...SHARED_OPTIONS,
  "palette": {
    "mode": "light",
    // The dark theme's cyan, deepened to read on a light page (6:1 as text on the cards).
    "primary": {
      "main": COLORS.teal,
      "contrastText": COLORS.white
    },
    // Icons in it (the results table's stale price marker) need 3:1 on the cards.
    "warning": {
      "main": COLORS.burntOrange,
      "contrastText": COLORS.white
    },
    // Off-white cards on a grey page: softer than pure white, and the surfaces stand apart.
    "background": {
      "default": COLORS.paleGrey,
      "paper": COLORS.offWhite
    },
    // On a light page the "inverse" surfaces are dark.
    "inverse": {
      "main": COLORS.graphite,
      "light": COLORS.graphite,
      "border": COLORS.midGrey,
      "contrastText": COLORS.white
    },
    // Rises and drops in the theme's error and success colors, as in the dark theme.
    "chart": { "series": LIGHT_CHART_SERIES_COLORS, "rise": COLORS.red, "drop": COLORS.forestGreen },
    // MUI's own: a light dialog has no overlay to drop, so it looks as any other.
    "dialogBackdrop": COLORS.shade,
  },
  // Flat surfaces: cards and the app bar get a thin border in place of a drop shadow. Menus,
  // popovers and dialogs (`ELEVATION.floating`) keep their shadow, since they float over the page.
  // Autocomplete dropdowns stay at MUI's elevation 1, unlike the dark theme's: the border that
  // gives them reads well against a light panel.
  "components": {
    ...SHARED_OPTIONS.components,
    "MuiPaper": {
      "styleOverrides": {
        "root": ({ ownerState, theme }) =>
          ownerState.variant !== "outlined" && ownerState.elevation !== undefined
            && ownerState.elevation > 0 && ownerState.elevation <= ELEVATION.maxFlat
            ? { boxShadow: "none", border: `1px solid ${theme.palette.divider}` }
            : {},
      },
    },
    "MuiButton": { "defaultProps": { "disableElevation": true } },
    "MuiAppBar": {
      "styleOverrides": {
        "root": { borderWidth: "0 0 1px" },
      },
    },
  },
});

export const THEMES: Record<ColorMode, Theme> = { dark: darkTheme, light: lightTheme };

const SERIES_PALETTES = [CHART_SERIES_COLORS, LIGHT_CHART_SERIES_COLORS];

/**
 * A stored series color as drawn in the current palette: a color from either mode's palette maps
 * to the same slot of `palette`; any other color is kept.
 */
export function themedSeriesColor(color: string, palette: string[]): string {
  for (const source of SERIES_PALETTES) {
    const slot = source.indexOf(color);
    if (slot >= 0) return palette[slot] ?? color;
  }
  return color;
}

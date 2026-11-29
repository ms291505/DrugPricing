# To do for an upcoming plan

Mike walked through the app on 2026-11-28 and pointed out the items below. Make one plan that
covers all of them. This document is a hand-off for the agent who writes that plan: it records
what Mike asked for, what was found in the code while listing the items, which items depend on
each other, and how they might split into PRs. It isn't the plan, and nothing here has been
implemented.

Two items need a conversation with Mike before their part of the plan can be written: item 5
(column order on desktop and on phones) and item 10 (what the Paper surface color means). The
plan should schedule those conversations rather than guess the answers.

## Suggested grouping

The plan can still ship in several PRs. This split came out of the walkthrough:

- **Polish PR:** items 1, 2, 3, 6, 7, and 8. These are copy and layout changes with nothing
  left to decide, so one reviewer can check them all in one browser pass.
- **Items 4 and 9:** each has one small open question (below). If Mike answers them while the
  plan is written, fold them into the polish PR; otherwise give each its own PR.
- **Item 5:** its own PR, after Mike settles the desktop and phone orders.
- **Items 10 and 11:** settle 10 first, then do 11 in the same PR or right after it.

### Dependencies

- **10 before 11.** Item 10 decides which surfaces get the Paper color, and item 11 sets the
  dialogs' surface, so doing 11 first risks restyling the dialogs twice.
- **1 and 2 change the same sentence** (the Welcome tagline), so keep them in one PR.
- **6, 7, and 8 change the same part of the chart cards** (the header, the bar caption under it,
  and the chevron beside the title, in `ExplorerGridItem` and `BarViz`), so keep them in one PR
  to avoid conflicts.
- Items 4, 5, and 9 are independent.
- **3 overlaps the [autocomplete plan](autocomplete.md).** Its PR 3 adds a full-screen phone
  picker (`TermPicker`) to `LabelerField` that shows the same notes as the dropdown, "Can't
  find a company?" included. Whichever lands second applies item 3's rule to both the dropdown
  and the picker.
- **11 touches the autocomplete plan's picker too:** `TermPicker` is a new `Dialog`, so a shared
  dialog style reaches it, and it goes full screen "as the global modal goes full screen", so
  changing `GlobalModal`'s full-screen rule changes the picker's reference.

There are no users yet, so no item needs to preserve saved data from older versions.

## Items

### Polish

- **1. Welcome hero: explain "NADAC" where it first appears.** In "Look up a drug's NADAC, …",
   show what the acronym stands for (National Average Drug Acquisition Cost) when someone hovers
   over or clicks the word. Every screen should behave the same, so it has to open on tap and
   keyboard focus too, not only on hover.
- **2. Welcome hero: shorten the tagline's ending.** Change "…and see when the benchmark changed
   and by how much." to "…and see notable price changes." The full line becomes "Look up a
   drug's NADAC, compare products and packages, and see notable price changes."
- **3. FDA search panel: "Can't find a company?" shouldn't take its own row.** The link sits by
   itself under the Labeler field, which adds height to the panel and pushes the Include
   checkboxes (Sample packages, Results without prices) further down. Move it into the Labeler
   field's dropdown (`LabelerField.tsx`), where it shows whenever the dropdown lists matching
   labelers. It doesn't show with the no-matches message, which already explains that products
   are listed under the company that registered the NDC and ends with a Learn more link to the
   same Help section (`COMPANY_HELP_SECTION`), or with the "Type at least 2 letters" and
   "Labelers couldn't load" messages. Two details for the plan to settle: how it sits beside
   the "Not the company you meant?" hint that shows when matches don't start a word, and how a
   keyboard user reaches a link inside the popup, since focus stays in the field and the arrow
   keys move through the options (the existing Learn more link has the same question). On a
   phone the autocomplete plan replaces the dropdown with a full-screen picker that shows the
   same notes, so the same rule applies there (see Dependencies).
- **6. Chart card header: put the date range and the item count on one line.** Under a card's
   title (for example "Eliquis · USD per each"), "Nov 5, 2025 – Nov 11, 2026" and "3 products"
   are on separate lines. Put them on one line when they fit and wrap only when they don't. Bar
   chart cards have the same two lines ("Latest price · Nov 5, 2025 – Nov 11, 2026", then "6
   packages"), so the change covers both chart types.
- **7. Bar chart card: move the legend caption below the chart.** "Dot: latest price · line:
   lowest to highest over these dates" sits above the chart, beside the Latest and Average
   toggle. Move it below the chart, above the View data and Download CSV buttons.
- **8. Explorer cards: remove collapsing for now.** Remove the chevron beside every explorer
   card's title (`ExplorerGridItem`), the Pinned section's Collapse all and Expand all button
   (`PinnedSection.tsx`), any default-collapsed system cards, and the `collapsed` field on pinned
   items, including where it's saved and read. No compatibility work is needed because there
   are no users yet, and the field-by-field loader ignores the old value left in Mike's own
   browser. Add an entry to `docs/future-work.md` for designing how explorer items can be
   minimized, and update the docs that describe collapsing: `client/CHARTS.md` (the collapse
   toggle), the "Selection and system-card collapse state aren't saved" line in
   `client/AGENTS.md` and the `persisted-state` skill, and the backlog's "Card header targets on
   the narrow tier" entry, which lists the collapse toggle among the small header buttons.

### Small, with one open question each

- **4. "Workspace changed in another tab or window" toast: make it dismissable.** The toast's
   only action is Reload, and it covers the results table. Add a way to close it. Open question:
   the window stays read-only after the toast is closed, so decide whether something else keeps
   showing that or whether the toast comes back when someone tries to make a change.
- **9. "Added a … chart" report: add a Pin button next to Show.** After Line or Bar adds a chart,
   the report line above the results ("Added a bar chart of 6 packages. Show") gets a Pin button
   beside Show, so the new chart can be pinned right away. Open question: the `autoPinCharts`
   setting ("Pin charts when you make them") already pins new charts, so when it's on, the
   button should either not appear or show that the chart is already pinned.

### Needs a conversation with Mike first

- **5. FDA results table, Packages and Products views: one default column order for both.** Start
   from the current Packages order (`COLUMNS` in `FdaPackageResultTable.tsx`, where Brand Name is
   first), make Generic Name, Form, Route, and Labeler default columns, move Generic Name right
   after the NDC, move Form right before Strength, and keep Route and Labeler at the end. That
   gives Brand Name, NDC, Generic Name, Latest Price, Price Activity, Form, Strength, Package
   Description, Route, and Labeler. Columns that aren't defaults (Latest Price Date, the price
   range columns, OTC, and so on) keep their places among these. Products uses the same order
   and leaves out what it doesn't have, such as Package Description; today it starts with
   Product NDC and puts Brand Name third (`FdaProductResultTable.tsx`).
   - **Before starting, talk with Mike to settle the desktop and phone orders together, and
     ship both in one PR.** Packages has a separate phone order (`NARROW_ORDER` in
     `FdaPackageResultTable.tsx`) that starts with NDC and Latest Price so the price shows
     without scrolling, and Products has no phone order. Decide whether the new order applies on
     phones, whether phones keep a price-first order, and whether Products gets a phone order of
     its own.
- **10. Surface rule: should the search panel be a Paper card or sit on the page background?**
    One idea is to keep the Paper surface for things that hold data (results, charts, and price
    changes) and put controls such as the search panel directly on the page background, so the
    surface itself means data. Mike isn't sure about it. **Whoever picks this up should interview
    Mike to work out the direction and advise him on the design choices** before changing
    anything: for example how the panel stays grouped without a card, workspace tabs and
    standalone Search, the light and dark themes, and what the rule means for the Welcome page
    cards and for dialogs (item 11).
- **11. Give every dialog the price change chart dialog's colors, from one shared place.** Only
    `PriceChangeChartDialog.tsx` has the touch-up: it removes the dark theme's elevation overlay
    from the dialog surface (`backgroundImage: "none"`, so it matches the cards) and darkens the
    backdrop with the `chartDialogBackdrop` theme role. `GlobalModal` (Settings, Help, About, and
    the other modals opened through `openModal`) never got either change. Put the styling in one
    place, such as a `MuiDialog` override in `theme.ts`, so every `Dialog` gets it, and give
    `chartDialogBackdrop` a more general name. The price change chart dialog stays a local
    `Dialog` rather than moving into `GlobalModal`, because its Pin button needs the tab's pin
    provider and `GlobalModal` is mounted at the root, outside it; the look can be shared without
    sharing the component.
    - In the same pass, look at one more difference: the chart dialog also goes full screen on
      short landscape phones (`max-height: 500px`), while `GlobalModal` goes full screen only
      below `sm`. Decide whether `GlobalModal` should follow the chart dialog's rule, and keep
      the autocomplete plan's `TermPicker` in step with whatever is decided.
    - Leave Back-button behavior out of this item: the backlog idea "Close a dialog with Back
      and stay on the current page" (`docs/future-work.md`) covers it for global and local
      dialogs alike.

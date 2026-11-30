# Name suggestions open after Search

Plan for the backlog item “FDA name suggestions open after Search when the names list loads late” in [future-work.md](../future-work.md). One small client PR to `dev`. Skills: `accessibility` (it changes when a list opens and closes).

## Cause

On desktop, `SuggestField` (`client/src/Components/SearchPanel/SuggestField.tsx`) keeps its own `open` state and passes `open={open && suggestions.length > 0}` to the MUI Autocomplete. Typing sets `open` to true, and the only path back to false is MUI's `onClose` (or a pick). MUI calls `onClose` on blur only while its popup is open, so while the names list is still loading, `suggestions` is empty, the popup is closed, and a blur leaves `open` true. When `useFdaNames` resolves, `suggestions` fills and the popup opens under a field that no longer has focus. Escape and a click away go through the input's own handlers, which no longer receive them, so nothing closes it until the user focuses the field and leaves again.

The sequence that shows it: focus Brand name for the first time (this starts the `fda-products/names` fetch), type a name, and click Search before the list arrives. Tab, a click on another field, or switching workspace tabs does the same.

The NADAC Description field runs the same code with `useNadacNames`, so it has the same bug when its list is slow; the FDA list is larger, which is likely why it was seen there first. The phone picker (`TermPicker`) is unaffected: it is a dialog that owns focus, and `open` is already forced false below `sm`.

A related case with the same cause: pressing Escape while the list is loading doesn't reach `onClose` either, so the list opens when it arrives even though the user dismissed it.

## Change

Tie `open` to focus so that only typing in the focused field can leave it true:

1. **Close on blur.** Add `onBlur={() => setOpen(false)}` to the Autocomplete. Autocomplete spreads unknown props to its root, and React's `onBlur` bubbles from the input, so this runs on every blur whether or not the popup is open. MUI keeps focus on the input when an option, a group header, or the clear button is clicked (they prevent default on mousedown), so a pick or a clear doesn't blur; confirm that in the browser, including a click on the listbox's scrollbar.
2. **Close on Escape.** In the existing `onKeyDown`, set `open` to false on `Escape`. MUI's own Escape handling only runs while the popup is open, so this covers a dismissal during loading. ArrowDown still reopens the list through `onOpen`, as the comment there says.
3. Update the comment above `useState(false)` for `open` to say it is true only while the field has focus after a keystroke, and why: the list can arrive after the field loses focus.

Don't derive `open` from a separate focus state. The two handlers above keep the existing rule (focus and clicks don't open the list, typing does) with the smallest change, and a focus flag would need its own reset for restored tabs and Clear search.

## Checks

The client has no component tests (Vitest covers `library/` only), so this is a browser check rather than a new test. Don't add React Testing Library for this one fix.

To reproduce the late list, start from a fresh page load (the query's `staleTime: Infinity` means a list already fetched in this page load is never fetched again), and before focusing any name field, wrap `fetch` in the browser's console so a URL containing `/names` waits about five seconds before calling the original.

On `dev` first, to confirm the reproduction, then on the branch:

- [ ] FDA Brand name: type, click Search before the list arrives. After the delay, no list appears. Focus the field and type a character: suggestions open as before.
- [ ] FDA Generic name and NADAC Description: the same.
- [ ] Type, Tab away before the list arrives: no list. Type, press Escape before the list arrives: no list while focus stays in the field, and ArrowDown opens it once the list is loaded.
- [ ] With the list loaded and no delay: typing opens suggestions, clicking a suggestion fills the field and closes the list, the clear button empties the field, dragging the list's scrollbar keeps it open, and Enter on typed text still searches what was typed.
- [ ] A workspace tab: type in a field, switch tabs before the list arrives, and switch back. No list is open.
- [ ] Phone width (below `sm`): the picker opens and closes as before.

Run `npm run lint`, `npm test`, and `npm run build` in `client/`. When it merges, remove the item from `docs/future-work.md`.

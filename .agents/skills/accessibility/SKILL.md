---
name: accessibility
description: Use when adding, changing, or reviewing any client control, button, dialog, menu, tooltip, status message or toast, focus behavior, keyboard handling, touch target, hover style, or a layout that changes on narrow screens or phones. The client targets WCAG 2.2 Level AA.
---

# Accessibility

The client targets WCAG 2.2 Level AA. Chart-specific rules (the SVG's role and label, the readout's
status region, and the keys) are in
[client/CHARTS.md](../../../client/CHARTS.md#accessibility).

## Rules

1. **Start with semantic HTML and MUI's built-in keyboard and focus behavior.** A button is a
   `Button` or `IconButton`, a list is a list, and a heading is a heading.
2. **Give every control an accessible name and visible keyboard focus.** An icon button needs an
   `aria-label` or a visible label. MUI's `Tooltip` with a string title labels its child by
   default, which counts as a name; with `describeChild` it only describes the child, so the
   child needs its own name. Prefer an explicit `aria-label` on icon buttons either way, so the
   name doesn't depend on the tooltip's props.
3. **Keep a logical navigation order:** the tab order follows the reading order on every width
   tier.
4. **Announce status without moving focus.** A status message goes in an always-mounted
   `role="status"` line, present and empty from the first render, so screen readers hear the
   change. New content (a card, a result) doesn't take focus or scroll into view.
5. **Add custom focus handling only for a specific usability problem**, such as the user losing
   their place when their own action removes the focused control, and say why in a comment beside
   it. Never move focus because something new appeared. Try the flow with a keyboard first: if you can tell where you are and continue, keep
   the default. Helpers are in `client/src/Components/ui/focus.ts` (`fromKeyboard`, `holdsFocus`,
   `nearestVisible`).
6. **Same behavior on every screen.** Layout adapts to the width tier; interaction doesn't. A
   phone-only or desktop-only interaction needs a stated reason in its plan.

## Touch

- Don't focus a text field from code unless `fromKeyboard(event)` or the user asked to type: it
  opens the phone keyboard.
- No `event.currentTarget.focus()` in click handlers (ESLint rejects it): it shows a focus ring after a tap.
- Custom `&:hover` styles go inside `@media (hover: hover)`, or they stick after a tap. Open or
  selected states need their own look, not the hover one.
- Targets are at least 24px (2.5.8), and 44px on narrow layouts.

## Checks

- **Keyboard pass:** go through the change with Tab, Shift-Tab, Enter, Space, the arrow keys, and
  Esc. You should always see where focus is, and be able to continue without a mouse.
- **Screen reader pass** when the change announces something: VoiceOver on macOS in Safari or
  Chrome, and confirm the status line is read once, without focus moving.
- **iOS Simulator** (Safari on `http://localhost:5173`, or the worktree's slot port) for taps,
  sticky hover, and the on-screen keyboard. It has no VoiceOver.
- `npm run lint` in `client/`.

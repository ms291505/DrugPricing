import { act, fireEvent, screen, within } from "@testing-library/react";
import { ThemeProvider } from "@mui/material/styles";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { GlobalModalContextProvider } from "../Context/GlobalModalContext";
import { WorkspaceContextProvider } from "../Context/WorkspaceContext";
import { saveWorkspace } from "../library/persist";
import { darkTheme } from "../theme";
import type { SOURCES } from "./searchReaders";

/* What the search pages' component tests share: the app around a page, and its controls. */

/** The app's providers, but for the query client, which the harness supplies. */
export const inApp = (children: ReactNode) => (
  <MemoryRouter>
    <ThemeProvider theme={darkTheme}>
      <GlobalModalContextProvider>
        <WorkspaceContextProvider>{children}</WorkspaceContextProvider>
      </GlobalModalContextProvider>
    </ThemeProvider>
  </MemoryRouter>
);

/**
 * Saves a workspace of this source's tabs, each with a search for "<id> drug" and the first one
 * shown. A tab saved outside the workspace would be pruned when it loads.
 */
export function saveTabs({ source, saveTab }: typeof SOURCES[number], ...ids: string[]) {
  for (const id of ids) saveTab(id, `${id} drug`);
  saveWorkspace({ tabs: ids.map(id => ({ id, type: source, title: `Tab ${id}` })), layoutMode: "single", paneAssignment: ids.slice(0, 1) });
}

/** The queries of one labeled region. */
export const page = (name = "page") => within(screen.getByRole("region", { name }));
export const click = (name: string, button: string | RegExp) => fireEvent.click(page(name).getByRole("button", { name: button }));
export const searchButton = (name = "page") => page(name).getByRole<HTMLButtonElement>("button", { name: "Search" });

/** Types a term in a panel's field. */
export const type = (field: string, value: string, name = "page") =>
  fireEvent.change(page(name).getByLabelText(field, { selector: "input" }), { target: { value } });

/** Lets a request or render that shouldn't happen show up before it's checked. */
export const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve)));

export type TabType = "fda" | "nadac" | "new" | "collection";

// Each type's page and provider are in `tabTypeRegistry.ts`; this module imports no components.
const DEFAULT_TITLES: Record<TabType, string> = {
  fda: "New FDA Search",
  nadac: "New NADAC Search",
  new: "New Tab",
  collection: "New Collection",
};

export const defaultTitleFor = (tabType: TabType) => DEFAULT_TITLES[tabType];

export type WorkspaceTab = {
  id: string;
  type: TabType;
  title: string;
}

/**
 * The title the search on screen gave a tab: null without one, or a list when it can't be told
 * which of them it was (a NADAC search before the rules arrive, `nadacTabTitles`).
 */
export type SearchTitle = string | null | readonly string[];

/**
 * Whether a search tab's title follows its search: it is still its type's default, or the title
 * the search on screen gave it (`searchTitle`). A name the user chose doesn't.
 */
export function titleFollowsSearch(tab: WorkspaceTab, searchTitle: SearchTitle): boolean {
  if (tab.title === defaultTitleFor(tab.type)) return true;
  return typeof searchTitle === "string" ? tab.title === searchTitle : (searchTitle ?? []).includes(tab.title);
}

/**
 * A search tab's title after Clear search: its type's default again while it follows the search
 * (`titleFollowsSearch`), else unchanged.
 */
export function titleAfterClear(tab: WorkspaceTab, searchTitle: SearchTitle): string {
  return titleFollowsSearch(tab, searchTitle) ? defaultTitleFor(tab.type) : tab.title;
}

/**
 * A search tab's title when the title its search gives changes without a new search: a search
 * made before app-init answered was titled without the rules, and they can change its title.
 * The new title (the default when the search now has none) while the tab follows the old one,
 * else unchanged.
 */
export function titleAfterSearchTitleChange(tab: WorkspaceTab, oldTitle: string | null, newTitle: string | null): string {
  if (oldTitle === newTitle || !titleFollowsSearch(tab, oldTitle)) return tab.title;
  return newTitle ?? defaultTitleFor(tab.type);
}

export function validateTabTitle(newTitle: string, oldTitle?: string) {
  let isValid = true;

  if (newTitle.trim() === "") isValid = false;

  if (oldTitle && newTitle.trim() === oldTitle) isValid = false;

  return isValid;
}

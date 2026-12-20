import { SEARCH_QUERY_KEYS } from "./constants";
import type { SearchSource } from "./types";

/**
 * A search's React Query key: its source and the load it fetches, null while there's nothing to
 * load (the disabled query). The query and `useSearchLoad`, which looks up whether the server
 * refused a load, both build their key here, so they always mean the same cache entry.
 *
 * The load goes in as is. FDA widens its dates only when it sends the request
 * (`useFdaSearchQuery`). Keys hold search terms, so they stay in memory and out of logs.
 */
export const searchQueryKey = <L>(source: SearchSource, load: L | null) =>
  [SEARCH_QUERY_KEYS[source], load] as const;

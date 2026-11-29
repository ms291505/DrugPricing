import { useQuery } from "@tanstack/react-query";
import { getFdaNames } from "../api/fdaEndpoints";
import { getNadacNames } from "../api/nadacEndpoints";
import {
  buildFdaNameIndexes, buildNadacNameIndex, type FdaName, type FdaNameIndexes, type NadacNameIndex, type NadacNameList,
} from "../library/drugNames";

/**
 * Each fetched list's index, built once however many fields use it. Every mounted page shares the
 * query's data, hidden workspace tabs included, so the list's identity names the index.
 */
const nadacIndexes = new WeakMap<NadacNameList, NadacNameIndex>();
const fdaIndexes = new WeakMap<FdaName[], FdaNameIndexes>();

function indexFor<L extends object, I>(cache: WeakMap<L, I>, list: L | undefined, build: (list: L) => I): I | null {
  if (!list) return null;
  let index = cache.get(list);
  if (!index) cache.set(list, index = build(list));
  return index;
}

type Names<I> = { index: I | null, isLoading: boolean, isError: boolean };

// Fetched once a field is first used (`enabled`) and kept for the session: the data loads at most
// once a day, and a restored tab shows its typed text without the list.
const listQuery = { staleTime: Infinity, gcTime: Infinity } as const;

/** The NADAC descriptions and their index, for the Description field. */
export function useNadacNames(enabled: boolean): Names<NadacNameIndex> {
  const { data, isLoading, isError } = useQuery({ queryKey: ["nadacNames"], queryFn: ({ signal }) => getNadacNames(signal), enabled, ...listQuery });
  return { index: indexFor(nadacIndexes, data, buildNadacNameIndex), isLoading, isError };
}

/** The priced FDA names and an index for each field, for Brand name and Generic name. */
export function useFdaNames(enabled: boolean): Names<FdaNameIndexes> {
  const { data, isLoading, isError } = useQuery({ queryKey: ["fdaNames"], queryFn: ({ signal }) => getFdaNames(signal), enabled, ...listQuery });
  return { index: indexFor(fdaIndexes, data, buildFdaNameIndexes), isLoading, isError };
}

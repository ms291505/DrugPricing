import { afterEach, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import type {
  AdvancedFdaSearchRequest, AppInitResponse, FdaProductSearchResponse, NadacPriceResponse, NadacSearchResponse,
} from "../api/types";
import { shouldRetry, TOO_MANY_ROWS } from "../library/apiErrors";
import type { SearchSource } from "../library/types";
import examples from "../../../shared/search-rule-examples.json";

/*
 * Renders search components with the real providers, hooks and API code over a controlled server.
 * The server is `fetch`, so a failed response becomes an `ApiError` the way it does in the app.
 * Files that use it start with `// @vitest-environment jsdom`.
 */

type SearchResponses = { fda: FdaProductSearchResponse, nadac: NadacSearchResponse };
/** The body NADAC search sends (`getNadacSearchResults`). */
type NadacSearchBody = { ndcDescription: string | null, ndc: string | null, minDate: string, maxDate: string };
type SearchBodies = { fda: AdvancedFdaSearchRequest, nadac: NadacSearchBody };

/** One search POST, waiting until the test answers it. */
export type SearchPost<S extends SearchSource> = {
  body: SearchBodies[S],
  resolve: (response: SearchResponses[S]) => void,
  /** Fails with this status, and the server's error `code` when it has one. */
  reject: (status: number, code?: string) => void,
  /** The server's refusal of a search that matches too many rows. */
  refuse: () => void,
  /** Whether the client gave up on the request. */
  aborted: () => boolean,
};

const SEARCH_PATHS: Record<SearchSource, string> = {
  fda: "/fda-products/advanced-search",
  nadac: "/nadac-prices/search",
};

/** What startup answers: data through 2026-12-16, and the server's search rules. */
export const APP_INIT: AppInitResponse = {
  up: true,
  firstNadacAsOfDate: "2022-01-05",
  lastNadacAsOfDate: "2026-12-16",
  routeNames: [],
  dosageFormNames: [],
  searchRules: {
    minNdcDescriptionLength: 5,
    minNdcLength: 5,
    maxNdcLength: 11,
    minFdaNameLength: 5,
    genericWords: examples.genericWords,
    wholeWords: examples.wholeWords,
  },
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A response the test settles. An aborted request rejects, as `fetch` does. */
function pendingResponse(signal?: AbortSignal | null) {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((settle, reject) => {
    resolve = settle;
    signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  });
  return { promise, resolve };
}

const clients: QueryClient[] = [];

afterEach(() => {
  // Testing Library cleans up by itself only with Vitest's globals, which this project leaves off.
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  vi.unstubAllGlobals();
});

/**
 * One test's server and query client. Every `render` from one harness shares the client, as
 * pages in the app do.
 *
 * @param startup - "pending" holds app-init until `startup.resolve()` or `startup.reject()`
 */
export function createSearchHarness({ startup = "ready" }: { startup?: "ready" | "pending" } = {}) {
  const appInit = pendingResponse();
  let appInitRequests = 0;
  const posts: { [S in SearchSource]: SearchPost<S>[] } = { fda: [], nadac: [] };

  const receive = <S extends SearchSource>(source: S, init?: RequestInit) => {
    const { promise, resolve } = pendingResponse(init?.signal);
    const reject = (status: number, code?: string) => resolve(json({ message: `Failed with ${status}`, code }, status));
    const received: SearchPost<S>[] = posts[source];
    received.push({
      body: JSON.parse(init?.body as string) as SearchBodies[S],
      resolve: response => resolve(json(response)),
      reject,
      refuse: () => reject(422, TOO_MANY_ROWS),
      aborted: () => init?.signal?.aborted ?? false,
    });
    return promise;
  };

  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    // A body can be read only once, so each request gets its own copy.
    if (url.endsWith("/app-init")) {
      appInitRequests++;
      return appInit.promise.then(response => response.clone());
    }
    if (init?.method === "POST" && url.endsWith(SEARCH_PATHS.fda)) return receive("fda", init);
    if (init?.method === "POST" && url.endsWith(SEARCH_PATHS.nadac)) return receive("nadac", init);
    return Promise.reject(new Error(`The search harness has no answer for ${init?.method ?? "GET"} ${url}`));
  });

  // The same options as App.tsx.
  const client = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, refetchOnReconnect: false, retry: shouldRetry } },
  });
  clients.push(client);

  const controls = {
    resolve: () => appInit.resolve(json(APP_INIT)),
    reject: (status: number) => appInit.resolve(json({}, status)),
    /** How many times app-init was asked for. */
    requests: () => appInitRequests,
  };
  if (startup === "ready") controls.resolve();

  return {
    startup: controls,
    /** Every search POST sent to a source, oldest first. Startup requests aren't in it. */
    posts,
    render: (ui: ReactElement) =>
      render(ui, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> }),
  };
}

/** One result row: an NDC, priced on this as-of date, or on the last one. Prescription unless `otc`. */
export type ResponseRow = string | { ndc: string, asOfDate?: string, otc?: boolean };

const toRow = (row: ResponseRow) => ({ asOfDate: "2026-12-16", otc: false, ...(typeof row === "string" ? { ndc: row } : row) });

const priceResponse = (ndc: string, asOfDate: string, isOtc: boolean): NadacPriceResponse => ({
  id: 1, ndc, ndcDescription: `DRUG ${ndc}`, nadacPerUnit: 1, effectiveDate: "2026-12-16", pricingUnit: 0, isOtc,
  explanationCode: [], classificationForRateSetting: 0, asOfDate, ndcDescriptionLower: `drug ${ndc}`,
  loadedAt: "2026-12-16", createdAt: "2026-12-16",
});

/** A successful NADAC response with one price for each NDC. */
export const nadacResponse = (...rows: ResponseRow[]): NadacSearchResponse =>
  ({ predicates: [], notices: [], data: rows.map(toRow).map(({ ndc, asOfDate, otc }) => priceResponse(ndc, asOfDate, otc)) });

/** A successful FDA response with one product, with one priced package, for each product NDC. */
export const fdaResponse = (...rows: ResponseRow[]): FdaProductSearchResponse => ({
  data: rows.map(toRow).map(({ ndc: productNdc, asOfDate, otc }, index) => ({
    id: index, productId: `${productNdc}_id`, productNdc, productTypeName: otc ? "HUMAN OTC DRUG" : "HUMAN PRESCRIPTION DRUG",
    proprietaryName: `Brand ${productNdc}`, nonProprietaryName: ["generic"], dosageFormName: "TABLET", routeName: ["ORAL"],
    startMarketingDate: "2020-01-01", marketingCategoryName: "ANDA", labelerName: "Labeler", substanceName: [],
    strengthNumber: ["10"], strengthUnit: ["mg/1"], pharmClasses: [],
    fdaPackageDetails: [{
      id: index, ndcPackageCode: `${productNdc}-01`, packageDescription: "30 TABLET in 1 BOTTLE",
      startMarketingDate: "2020-01-01", samplePackage: false, ndcPackageCodeStripped: `${productNdc}01`.replaceAll("-", ""),
      nadacPrices: [priceResponse(`${productNdc}01`.replaceAll("-", ""), asOfDate, otc)],
    }],
  })),
});

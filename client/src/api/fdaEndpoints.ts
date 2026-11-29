import type { FdaProductDetail } from "../library/types";
import { createApiPath, postJson, toApiError } from "./api";
import { mapFdaProductSearchResponse, type AdvancedFdaSearchRequest, type FdaNamesResponse, type FdaProductSearchResponse, } from "./types";
import type { FdaName } from "../library/drugNames";
import type { FdaProductSearchResult } from "../library/types";
import type { LabelerGroup } from "../library/labelers";

export const getAdvancedFdaSearchReqults = async (
  request: AdvancedFdaSearchRequest,
  signal?: AbortSignal,
): Promise<FdaProductSearchResult> => {
  const response = await postJson("fda-products/advanced-search", request, signal);

  if (!response.ok) {
    throw await toApiError(response);
  }

  const body = await response.json() as unknown as FdaProductSearchResponse;

  const products: FdaProductDetail[] = body.data.map(p => ({
    ...mapFdaProductSearchResponse(p),
    routeName: p.routeName.length === 0 ? ["N/A"] : p.routeName,
    dosageFormName: !p.dosageFormName ? "N/A" : p.dosageFormName,
  }))

  return (
    { products: products }
  );
}

/**
 * Every labeler group, for the Labeler field to match typed text against in the browser. The
 * request holds nothing the user typed.
 */
export const getFdaLabelers = async (signal?: AbortSignal): Promise<LabelerGroup[]> => {
  const response = await fetch(createApiPath("fda-products/labelers"), { signal });
  if (!response.ok) {
    throw await toApiError(response);
  }
  const body = await response.json() as { data: LabelerGroup[] };
  return body.data;
};

/**
 * Every priced brand and generic name, for the Brand name and Generic name fields to match typed
 * text against in the browser. The request holds nothing the user typed.
 */
export const getFdaNames = async (signal?: AbortSignal): Promise<FdaName[]> => {
  const response = await fetch(createApiPath("fda-products/names"), { signal });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json() as FdaNamesResponse).data;
};

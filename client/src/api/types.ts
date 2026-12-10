import type { NadacPrice, FdaProductDetail, NadacClassification, } from "../library/types";
import type { FdaName, NadacName, NadacNameList } from "../library/drugNames";
import type { SearchRules } from "../library/searchRules";

export type UpResponse = {
  up: boolean
}

export type ApiError = {
  name: "ApiError";
  status: number;
  statusText: string;
  message: string;
};

export const makeApiError = (status: number, statusText: string, message?: string): ApiError => ({
  name: "ApiError",
  status,
  statusText,
  message: message ?? `API error: ${status} ${statusText}`,
});

export const isApiError = (error: unknown): error is ApiError =>
  typeof error === "object" &&
  error !== null &&
  (error as ApiError).name === "ApiError";

export type NadacSearchPredicate = {
  field: string,
  operator: string,
  value: string
}

export type NadacPriceResponse = {
  id: number,
  ndc: string,
  ndcDescription: string,
  nadacPerUnit: number,
  effectiveDate: string,
  pricingUnit: number,
  pharmacyTypeIndicator?: string,
  isOtc: boolean,
  explanationCode: Array<string | number>,
  classificationForRateSetting: number,
  correspondingGenericNadacPerUnit?: number,
  correspondingGenericEffectiveDate?: string,
  asOfDate: string,
  ndcDescriptionLower: string,
  loadedAt: string,
  createdAt: string
}

// The server's `NadacClassification` enum, in its order: it arrives as the member's index.
const CLASSIFICATIONS = ["G", "B", "B_ANDA", "B_BIO"] as const;

const mapClassification = (classification: number): NadacClassification =>
  CLASSIFICATIONS[classification] ?? "unknown";

const mapPricingUnit = (pricingUnit: number) => {
  switch (pricingUnit) {
    case 0: return "each";
    case 1: return "milliliter";
    case 2: return "gram";
    default: return "unknown";
  }
}

export const mapNadacPriceResponse = (response: NadacPriceResponse): NadacPrice => ({
  id: response.id,
  ndc: response.ndc,
  ndcDescription: response.ndcDescription,
  nadacPerUnit: response.nadacPerUnit,
  effectiveDate: new Date(response.effectiveDate),
  pricingUnit: mapPricingUnit(response.pricingUnit),
  pharmacyTypeIndicator: response.pharmacyTypeIndicator,
  isOtc: response.isOtc,
  explanationCode: response.explanationCode,
  classificationForRateSetting: mapClassification(response.classificationForRateSetting),
  correspondingGenericNadacPerUnit: response.correspondingGenericNadacPerUnit,
  correspondingGenericEffectiveDate: response.correspondingGenericEffectiveDate
    ? new Date(response.correspondingGenericEffectiveDate)
    : undefined,
  asOfDate: new Date(response.asOfDate),
  ndcDescriptionLower: response.ndcDescriptionLower,
  loadedAt: new Date(response.loadedAt),
  createdAt: new Date(response.createdAt),
});

export type NadacSearchResponse = {

  predicates: Array<NadacSearchPredicate>,
  data: Array<NadacPriceResponse>,
  notices: Array<string>
}

export type NadacSearchResult = {

  prices: Array<NadacPrice>;
  predicates: Array<NadacSearchPredicate>,
  notices: Array<string>
}

type FdaPackageDetailResponse = {
  id: number,
  ndcPackageCode: string,
  packageDescription: string,
  startMarketingDate: string,
  endMarketingDate?: string,
  samplePackage: boolean,
  ndcPackageCodeStripped: string,
  nadacPrices: NadacPriceResponse[]
}

type FdaProductDetailResponse = {
  id: number,
  productId: string,
  productNdc: string,
  productTypeName: string,
  proprietaryName: string,
  proprietaryNameSuffix?: string,
  nonProprietaryName: string[],
  dosageFormName: string,
  routeName: string[],
  startMarketingDate: string,
  endMarketingDate?: string,
  marketingCategoryName: string,
  labelerName: string,
  substanceName: string[],
  strengthNumber: string[],
  strengthUnit: string[],
  pharmClasses: string[],
  deaSchedule?: string,
  listingRecordCertifiedThrough?: string,
  fdaPackageDetails: FdaPackageDetailResponse[]
}

export type FdaProductSearchResponse = {
  data: FdaProductDetailResponse[]
}

const mapFdaPackageResponse = (response: FdaPackageDetailResponse) => (
  {
    id: response.id,
    ndcPackageCode: response.ndcPackageCode,
    packageDescription: response.packageDescription,
    startMarketingDate: new Date(response.startMarketingDate),
    endMarketingDate: response.endMarketingDate ? new Date(response.endMarketingDate) : undefined,
    samplePackage: response.samplePackage,
    ndcPackageCodeStripped: response.ndcPackageCodeStripped,
    nadacPrices: response.nadacPrices.flatMap(p => (mapNadacPriceResponse(p)))
  }
)

const handleDateOrUndefined = (d: string | undefined) => {
  return d ? new Date(d) : undefined
}

export const mapFdaProductSearchResponse = (product: FdaProductDetailResponse) => {
  const result: FdaProductDetail = {
    id: product.id,
    productId: product.productId,
    productNdc: product.productNdc,
    productTypeName: product.productTypeName,
    proprietaryName: product.proprietaryName,
    proprietaryNameSuffix: product.proprietaryNameSuffix,
    nonProprietaryName: product.nonProprietaryName.flatMap(n => (n)),
    dosageFormName: product.dosageFormName,
    routeName: product.routeName.flatMap(r => (r)),
    startMarketingDate: new Date(product.startMarketingDate),
    endMarketingDate: handleDateOrUndefined(product.endMarketingDate),
    marketingCategoryName: product.marketingCategoryName,
    labelerName: product.labelerName,
    substanceName: product.substanceName.flatMap(s => (s)),
    strengthNumber: product.strengthNumber.flatMap(s => (s)),
    strengthUnit: product.strengthUnit.flatMap(s => (s)),
    pharmClasses: product.pharmClasses.flatMap(p => (p)),
    deaSchedule: product.deaSchedule,
    listingRecordCertifiedThrough: handleDateOrUndefined(product.listingRecordCertifiedThrough),
    fdaPackageDetails: product.fdaPackageDetails.flatMap(p => (mapFdaPackageResponse(p)))
  }

  return result;
}

export type AdvancedFdaSearchRequest = {

  // FDA Product
  proprietaryName?: string,
  nonProprietaryName?: string,
  dosageFormNames?: string[],
  routeNames?: string[],
  /** Labeler codes (`labelerCodes`); a product matches when its NDC starts with one. */
  labelerCodes?: string[],
  productNdc?: string,

  // FDA Package
  includeSamplePackages: boolean,

  // NadacPrice
  includeResultsWNoPrices: boolean,
  /** "YYYY-MM-DD". The server keeps prices on or after it (strictly: see `widenToAsOfDates`). */
  priceAsOfDateStart?: string,
  priceAsOfDateEnd?: string,
}

export type AppInitResponse = {
  up: boolean,
  firstNadacAsOfDate: string,
  lastNadacAsOfDate: string,
  routeNames: string[],
  dosageFormNames: string[],
  searchRules: {
    minNdcDescriptionLength: number,
    minNdcLength: number,
    maxNdcLength: number,
    minFdaNameLength: number,
    genericWords: string[],
    wholeWords: string[],
  },
}

/** What the app learns about the loaded data at startup. */
export type AppInit = {
  /** First and last NADAC as-of dates in the database, as ms (UTC midnight). */
  nadacDates: { first: number, last: number },
  routeNames: string[],
  dosageFormNames: string[],
  /** The search minimums and the generic-word rule (`library/searchRules.ts`). */
  searchRules: SearchRules,
}

export const mapAppInitResponse = (response: AppInitResponse): AppInit => ({
  nadacDates: {
    first: Date.parse(response.firstNadacAsOfDate),
    last: Date.parse(response.lastNadacAsOfDate),
  },
  routeNames: response.routeNames,
  dosageFormNames: response.dosageFormNames,
  searchRules: {
    ...response.searchRules,
    genericWords: new Set(response.searchRules.genericWords),
    wholeWords: new Set(response.searchRules.wholeWords),
  },
});

/** `GET nadac-prices/names`: every description with its price dates, and the as-of calendar. */
export type NadacNamesResponse = {
  data: {
    name: string,
    ndcCount: number,
    firstAsOfDate: string,
    lastAsOfDate: string,
    firstRxAsOfDate: string | null,
    lastRxAsOfDate: string | null,
  }[],
  asOfDates: string[],
};

export const mapNadacNamesResponse = ({ data, asOfDates }: NadacNamesResponse): NadacNameList => ({
  names: data.map((name): NadacName => ({
    name: name.name,
    ndcCount: name.ndcCount,
    firstAsOfDate: new Date(name.firstAsOfDate),
    lastAsOfDate: new Date(name.lastAsOfDate),
    firstRxAsOfDate: name.firstRxAsOfDate === null ? null : new Date(name.firstRxAsOfDate),
    lastRxAsOfDate: name.lastRxAsOfDate === null ? null : new Date(name.lastRxAsOfDate),
  })),
  asOfDates: asOfDates.map(date => new Date(date)),
});

/** `GET fda-products/names`: every priced brand and generic name. */
export type FdaNamesResponse = { data: FdaName[] };

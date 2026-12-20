// Cross-page wiring for standalone Search: the FDA to NADAC handoff action and offer. Both are
// optional, unlike the search contexts, so a page reads them without a host that provides them.
import { createContext } from "react";

/**
 * Stable action for standalone FDA search only. Null where no host provides it, as in a workspace
 * tab, which hides the offer to try NADAC.
 */
export const TryNadacContext = createContext<((description: string) => void) | null>(null);

/** A new object represents a deliberate handoff, including a repeat of the same terms. */
export type NadacOffer = { description: string };
/** Null without a handoff: the NADAC draft is left alone. */
export const NadacOfferContext = createContext<NadacOffer | null>(null);

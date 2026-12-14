import type { Variant } from "./types";

/** A step outcome from a qap-states state. */
export const v = (id: string, label: string, why: string, src: string, stops = false): Variant => ({ id, label, why, src, stops });

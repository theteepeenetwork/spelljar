import type { Handwriting } from "../data/types";

/**
 * The class's usual letters on printed sheets. Joined handwriting (Storyjar
 * Joined) unless the class has chosen print letters; a record from before the
 * choice was stored either way is joined too.
 */
export function usualHand(klass: { handwriting?: Handwriting } | null | undefined): Handwriting {
  return klass?.handwriting === "print" ? "print" : "joined";
}

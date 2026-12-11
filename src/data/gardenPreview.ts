/**
 * The garden preview (#/jardim/previa) shows every stage without changing
 * anything. It is for testing: turn it off for the public with
 * VITE_MURAL_GARDEN_PREVIEW=off.
 */
export const gardenPreviewEnabled =
  import.meta.env.VITE_MURAL_GARDEN_PREVIEW !== "off";

export const ASSET_CLASS_OPTIONS = [
  { value: "LAND",  label: "Land" },
  { value: "BLDG",  label: "Buildings" },
  { value: "MV",    label: "Motor vehicles" },
  { value: "OFF",   label: "Office equipment" },
  { value: "ICT",   label: "ICT equipment" },
  { value: "FURN",  label: "Furniture & fittings" },
  { value: "PM",    label: "Plant & machinery" },
  { value: "PTA",   label: "Portable & attractive" },
  { value: "INTG",  label: "Intangible assets" },
  { value: "RAIL",  label: "Railway" },
  { value: "ROAD",  label: "Roads infrastructure" },
  { value: "INFRA", label: "Other infrastructure" },
  { value: "BIO",   label: "Biological assets" },
  { value: "SUBS",  label: "Subsoil assets" },
  { value: "WIP",   label: "Work in progress" },
] as const;

/** Excludes LAND and WIP (non-depreciable). */
export const DEPRECIABLE_CLASS_OPTIONS = ASSET_CLASS_OPTIONS.filter(
  (c) => c.value !== "LAND" && c.value !== "WIP",
);

export const ASSET_CLASS_LABEL: Record<string, string> = Object.fromEntries(
  ASSET_CLASS_OPTIONS.map((c) => [c.value, c.label]),
);

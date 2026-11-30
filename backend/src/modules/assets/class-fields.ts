import { badRequest } from '../../platform/errors.js';
import type { FieldError } from '../../platform/errors.js';

/**
 * Class-specific registration fields, taken from the Kisumu County asset
 * register workbook (one sheet per class). Values are stored in
 * `attrs` on the registration and copied to the asset when it is posted.
 *
 * Columns the workbook shares with the standard form (make/model, serial no.,
 * source of funds, mode of acquisition, condition, cost, dates, location) use
 * the standard fields and are not repeated here. Depreciation and NBV come from
 * the valuation module.
 *
 * The same list drives the form (GET /assets/class-fields), server validation
 * and the report columns, so adding a field here is the whole change.
 */
/**
 * `gps` is a "latitude, longitude" pair in decimal degrees (WGS 84), e.g. "-0.091702, 34.767956".
 * `gps_list` is a list of such points, labelled A, B, C… in order (a land parcel's boundary corners).
 */
export type ClassFieldType = 'text' | 'number' | 'date' | 'select' | 'gps' | 'gps_list';

export interface ClassField {
  /** Key inside `attrs`. Shared across classes when the meaning is the same. */
  key: string;
  label: string;
  type: ClassFieldType;
  options?: string[];
  required?: boolean;
  hint?: string;
  unit?: string;
  /**
   * Picking a value here pre-fills another field of the same class
   * (`fills.values[chosen]` goes into `fills.key`). The person can still
   * change the filled value; the server does not enforce the pairing.
   */
  fills?: { key: string; values: Record<string, string> };
  /** `gps_list`: rows shown on a new form, and how many points a list must have if given. */
  points?: { shown: number; min: number; max: number };
}

/** Labels for the points of a `gps_list`: A, B, C… (lists stop at Z). */
export const pointLabel = (i: number) => String.fromCharCode(65 + i);
export const MAX_LIST_POINTS = 26;

const f = (key: string, label: string, type: ClassFieldType = 'text', extra: Partial<ClassField> = {}): ClassField =>
  ({ key, label, type, ...extra });

const YES_NO = ['Yes', 'No'];
const FREE_LEASE = ['Freehold', 'Leasehold'];

const usefulLife = f('useful_life_years', 'Estimated useful life', 'number', { unit: 'years' });
const pvNumber = f('pv_number', 'PV number', 'text', { hint: 'Payment voucher number' });
const replacementDate = f('replacement_date', 'Replacement date', 'date', { hint: 'If applicable' });
const landRegistryId = f('land_registry_id', 'Land registry ID');
const lengthKm = f('length_km', 'Length', 'number', { unit: 'km' });
const unitOfMeasure = f('unit_of_measure', 'Unit of measurement', 'text', { hint: 'Pieces, acres, etc.' });
const quantity = f('quantity', 'Quantity', 'number');
const gps = f('gps', 'GPS coordinates', 'gps', { hint: 'Latitude, longitude in decimal degrees' });
const gpsStart = f('gps_start', 'GPS at start point', 'gps', { hint: 'Latitude, longitude in decimal degrees' });
const gpsEnd = f('gps_end', 'GPS at end point', 'gps', { hint: 'Latitude, longitude in decimal degrees' });
const rental = f('annual_rental_income', 'Annual rental income', 'number', { unit: 'KES', hint: 'For investment property' });

const EQUIPMENT = [pvNumber, replacementDate];

/**
 * Usual surface for each road class (Kenya road classification): A, B and C
 * roads (international, national trunk and primary) are bitumen, D (secondary)
 * gravel and E (minor) earth. "Other" fills nothing.
 */
export const ROAD_CLASS_SURFACE: Record<string, string> = { A: 'Bitumen', B: 'Bitumen', C: 'Bitumen', D: 'Gravel', E: 'Earth' };

export const CLASS_FIELDS: Record<string, ClassField[]> = {
  LAND: [
    f('land_category', 'Category', 'select', { options: ['Land', 'Investment property'] }),
    f('title_no', 'L.R. / certificate no.', 'text', { required: true, hint: 'Or other unique identifier' }),
    f('ownership_document', 'Document of ownership held', 'select', { required: true, options: ['Title deed', 'Certificate of lease', 'Allotment letter', 'Other'] }),
    f('proprietor', 'Proprietorship details', 'text', { hint: 'As per the document of title' }),
    f('size_ha', 'Size', 'number', { unit: 'ha' }),
    f('ownership_status', 'Ownership status', 'select', { options: FREE_LEASE }),
    f('county', 'County'),
    f('nearest_town', 'Nearest town / location'),
    gps,
    // The County Land Register's Polygon columns A–D: GPS readings of the plot's corners.
    f('polygon', 'Boundary corners', 'gps_list', {
      hint: 'GPS reading at each corner of the plot, going round in order. Add corners for an irregular plot.',
      points: { shown: 4, min: 3, max: MAX_LIST_POINTS },
    }),
    f('boundary_notes', 'Boundary notes', 'text', { hint: 'Anything about the boundary the corners do not show' }),
    f('registration_date', 'Registration date', 'date'),
    f('dispute_status', 'Disputed / undisputed', 'select', { options: ['Undisputed', 'Disputed'] }),
    f('encumbrances', 'Encumbrances'),
    f('planning_status', 'Planned / unplanned', 'select', { options: ['Planned', 'Unplanned'] }),
    f('land_use', 'Purpose / use of land'),
    f('survey_status', 'Surveyed / not surveyed', 'select', { options: ['Surveyed', 'Not surveyed'] }),
    f('fair_value', 'Fair value', 'number', { unit: 'KES', hint: 'Ministry of Lands zonal map or land index' }),
    rental,
  ],
  BLDG: [
    f('building_category', 'Category', 'select', { options: ['Building', 'Investment property'] }),
    f('building_ownership', 'Building ownership'),
    f('building_no', 'Building no.'),
    f('institution_no', 'Institution no.'),
    f('nearest_town', 'Nearest town / shopping centre'),
    f('street', 'Street'),
    f('county', 'County'),
    f('title_no', 'L.R. no.'),
    f('plot_size_ha', 'Size of land', 'number', { unit: 'ha' }),
    f('ownership_status', 'Ownership status', 'select', { options: FREE_LEASE }),
    f('building_type', 'Type of building', 'select', { options: ['Permanent', 'Temporary'] }),
    f('designated_use', 'Designated use'),
    usefulLife,
    f('floors', 'No. of floors', 'number'),
    f('plinth_area_sqm', 'Plinth area', 'number', { unit: 'm²' }),
    gps,
    rental,
  ],
  MV: [
    f('registration_no', 'Vehicle registration no.', 'text', { required: true }),
    f('engine_no', 'Engine no.'),
    f('chassis_no', 'Chassis no.'),
    pvNumber,
    replacementDate,
    f('log_book', 'Has a log book?', 'select', { options: YES_NO }),
  ],
  OFF: EQUIPMENT,
  ICT: EQUIPMENT,
  FURN: EQUIPMENT,
  PM: EQUIPMENT,
  PTA: EQUIPMENT,
  INTG: [
    f('ownership_document', 'Document of ownership', 'text'),
    f('acquired_from', 'Acquired from'),
    usefulLife,
  ],
  RAIL: [
    f('railway_id', 'Railway ID'),
    lengthKm,
    f('rail_type', 'Type of rail'),
    gpsStart,
    gpsEnd,
    f('amenities', 'Amenities available'),
    landRegistryId,
    usefulLife,
  ],
  ROAD: [
    f('road_id', 'Road ID'),
    lengthKm,
    f('road_class', 'Class of road', 'select', { options: ['A', 'B', 'C', 'D', 'E', 'Other'], fills: { key: 'road_surface', values: ROAD_CLASS_SURFACE } }),
    f('road_surface', 'Type of road', 'select', { options: ['Bitumen', 'Concrete', 'Gravel', 'Earth', 'Other'], hint: 'Filled from the class of road; change it if this road differs' }),
    f('chainage_start', 'Start chainage', 'number', { unit: 'km', hint: 'Distance along the road, e.g. 2.350 for 2+350' }),
    f('chainage_end', 'End chainage', 'number', { unit: 'km', hint: 'Distance along the road, e.g. 14.800 for 14+800' }),
    gpsStart,
    gpsEnd,
    f('amenities', 'Amenities available'),
    landRegistryId,
    usefulLife,
  ],
  INFRA: [
    f('length_km', 'Length (if applicable)', 'number', { unit: 'km' }),
    f('size_description', 'Size', 'text', { hint: 'Area, production capacity, etc.' }),
    gps,
    pvNumber,
  ],
  BIO: [
    f('bio_category', 'Category of asset'),
    unitOfMeasure,
    quantity,
    f('unit_cost', 'Unit cost', 'number', { unit: 'KES' }),
    f('fair_value', 'Fair value', 'number', { unit: 'KES' }),
    usefulLife,
  ],
  SUBS: [
    f('mineral_type', 'Mineral type', 'text', { hint: 'Diamond, gold, copper, etc.' }),
    unitOfMeasure,
    quantity,
    usefulLife,
  ],
  WIP: [
    f('wip_category', 'Asset category'),
    f('start_date', 'Start date', 'date'),
    f('expected_completion_date', 'Expected completion date', 'date'),
    f('percent_complete', 'Percentage of completion', 'number', { unit: '%' }),
    f('commitment_next_year', 'Commitment in next financial year', 'number', { unit: 'KES' }),
    f('commitment_beyond', 'Commitment beyond next financial year', 'number', { unit: 'KES' }),
    f('class_transferred_to', 'Class of assets to be transferred to'),
  ],
};

/**
 * Standard columns that are NOT common to every register. The workbook is the
 * reference: only department, class, description, cost, source of funds and
 * notes are asked for every asset. Everything below appears only for the
 * classes whose sheet has it, under the sheet's own label (a string is the
 * label; absent means the class does not ask for it).
 */
export interface StandardFieldUse {
  serialNo?: string;
  makeModel?: string;
  acquisitionDate?: string;
  commissionedDate?: string;
  yearOfPurchase?: string;
  modeOfAcquisition?: string;
  condition?: string;
}

const EQUIPMENT_USE: StandardFieldUse = {
  serialNo: 'Serial number', makeModel: 'Make & model', acquisitionDate: 'Date of delivery / installation', condition: 'Asset condition',
};

export const CLASS_STANDARD_FIELDS: Record<string, StandardFieldUse> = {
  LAND: { acquisitionDate: 'Acquisition date', modeOfAcquisition: 'Mode of acquisition' },
  BLDG: { acquisitionDate: 'Date of purchase / building commissioning', modeOfAcquisition: 'Mode of acquisition' },
  MV: { makeModel: 'Make & model', yearOfPurchase: 'Year of purchase', condition: 'Asset condition' },
  OFF: EQUIPMENT_USE, ICT: EQUIPMENT_USE, FURN: EQUIPMENT_USE, PM: EQUIPMENT_USE, PTA: EQUIPMENT_USE,
  INTG: {},
  RAIL: { commissionedDate: 'Date of commissioning' },
  ROAD: { commissionedDate: 'Date of commissioning' },
  INFRA: { makeModel: 'Make & model', commissionedDate: 'Date of installation / commissioning', condition: 'Asset condition' },
  BIO: {},
  SUBS: {},
  WIP: {},
};

/**
 * Documents each class is expected to carry (title deed for land, log book for
 * vehicles…). All are optional so a draft can be saved first; the register
 * shows what is still missing. Every class can also take any number of
 * `supporting` documents (LPO, invoice, delivery note, photos).
 */
export interface ClassDocument { docType: string; label: string; hint?: string }

export const SUPPORTING_DOCUMENT: ClassDocument = { docType: 'supporting', label: 'Other supporting documents', hint: 'LPO, invoice, delivery note, photos' };

export const CLASS_DOCUMENTS: Record<string, ClassDocument[]> = {
  LAND: [
    { docType: 'title_deed', label: 'Title deed / certificate / allotment letter', hint: 'The document of ownership' },
    { docType: 'survey_plan', label: 'Survey map or plan' },
  ],
  BLDG: [
    { docType: 'ownership_document', label: 'Title or ownership document' },
    { docType: 'building_plans', label: 'Approved building plans / completion certificate' },
  ],
  MV: [{ docType: 'log_book', label: 'Log book' }],
  INTG: [{ docType: 'ownership_document', label: 'Document of ownership' }],
  RAIL: [{ docType: 'land_registry_document', label: 'Land registry document' }],
  ROAD: [{ docType: 'land_registry_document', label: 'Land registry document' }],
};

/** Keys other modules write into `attrs` themselves. Always allowed, never validated. */
const SYSTEM_KEYS = new Set(['source', 'assetClass']);

/** Every distinct class field, for report columns. First definition of a key wins. */
export function allClassFields(): ClassField[] {
  const seen = new Map<string, ClassField>();
  for (const fields of Object.values(CLASS_FIELDS)) for (const fl of fields) if (!seen.has(fl.key)) seen.set(fl.key, fl);
  return [...seen.values()];
}

/**
 * Check `attrs` against the class's field list and return it cleaned: values
 * trimmed, empty values dropped. Unknown keys and badly typed values are
 * rejected. `requireMandatory` is for registrations typed in by a person;
 * drafts raised by other modules (e.g. a GRN) are completed by hand later.
 */
export function parseClassAttrs(classCode: string, attrs: Record<string, unknown> | undefined, requireMandatory: boolean): Record<string, unknown> {
  const fields = CLASS_FIELDS[classCode] ?? [];
  const byKey = new Map(fields.map((x) => [x.key, x]));
  const out: Record<string, unknown> = {};
  const errors: FieldError[] = [];

  for (const [key, raw] of Object.entries(attrs ?? {})) {
    if (SYSTEM_KEYS.has(key)) { out[key] = raw; continue; }
    const def = byKey.get(key);
    if (!def) { errors.push({ field: `attrs.${key}`, message: 'Not a field for this asset class' }); continue; }
    if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) continue;

    if (def.type === 'number') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n) || n < 0) errors.push({ field: `attrs.${key}`, message: `${def.label} must be a number, zero or more` });
      else out[key] = n;
    } else if (def.type === 'date') {
      // Round-trip, because Date.parse accepts 2026-02-31 and Postgres ::date does not.
      const real = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && new Date(`${raw}T00:00:00Z`).toISOString().slice(0, 10) === raw;
      if (!real) errors.push({ field: `attrs.${key}`, message: `${def.label} must be a date` });
      else out[key] = raw;
    } else if (def.type === 'gps') {
      const point = typeof raw === 'string' ? parseGps(raw) : null;
      if (!point) errors.push({ field: `attrs.${key}`, message: `${def.label} must be latitude, longitude in decimal degrees, e.g. -0.0917, 34.7680` });
      else out[key] = point;
    } else if (def.type === 'gps_list') {
      const parsed = parseGpsList(raw, def);
      if ('errors' in parsed) errors.push(...parsed.errors.map((message) => ({ field: `attrs.${key}`, message })));
      else if (parsed.points.length) out[key] = parsed.points;
    } else if (def.type === 'select') {
      if (typeof raw !== 'string' || !def.options?.includes(raw)) errors.push({ field: `attrs.${key}`, message: `${def.label} must be one of: ${def.options?.join(', ')}` });
      else out[key] = raw;
    } else if (typeof raw !== 'string') {
      errors.push({ field: `attrs.${key}`, message: `${def.label} must be text` });
    } else {
      out[key] = raw.trim();
    }
  }

  const [from, to] = [out.chainage_start, out.chainage_end];
  if (typeof from === 'number' && typeof to === 'number' && to < from) {
    errors.push({ field: 'attrs.chainage_end', message: 'End chainage must not be before the start chainage' });
  }

  if (requireMandatory) {
    for (const def of fields) {
      if (def.required && out[def.key] === undefined) errors.push({ field: `attrs.${def.key}`, message: `${def.label} is required` });
    }
  }
  if (errors.length) throw badRequest('Some asset details are not valid', errors);
  return out;
}

/**
 * A list of points, as an array or as text with one point per line (what the form sends).
 * Blank rows at the end are dropped; a blank row before a filled one is refused, since it
 * would shift every later corner's letter. Empty input is an empty list.
 */
export function parseGpsList(raw: unknown, def: Pick<ClassField, 'label' | 'points'>): { points: string[] } | { errors: string[] } {
  const rows = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\r?\n/) : null;
  if (!rows || rows.some((r) => typeof r !== 'string')) return { errors: [`${def.label} must be a list of points`] };
  const trimmed = (rows as string[]).map((r) => r.trim());
  while (trimmed.length && trimmed[trimmed.length - 1] === '') trimmed.pop();
  const errors: string[] = [];
  const points: string[] = [];
  trimmed.forEach((r, i) => {
    const p = r === '' ? null : parseGps(r);
    if (r === '') errors.push(`${def.label}: corner ${pointLabel(i)} is empty. Fill it in or remove it.`);
    else if (!p) errors.push(`${def.label}: corner ${pointLabel(i)} must be latitude, longitude in decimal degrees, e.g. -0.0917, 34.7680`);
    else points.push(p);
  });
  const { min = 1, max = MAX_LIST_POINTS } = def.points ?? {};
  if (trimmed.length && trimmed.length < min) errors.push(`${def.label}: give at least ${min} points, or none`);
  if (trimmed.length > max) errors.push(`${def.label}: at most ${max} points`);
  return errors.length ? { errors } : { points };
}

/** A class value as text: a point list reads "A: lat, lng; B: lat, lng…". */
export function classValueText(def: Pick<ClassField, 'type'>, value: unknown): string {
  if (def.type === 'gps_list' && Array.isArray(value)) return value.map((p, i) => `${pointLabel(i)}: ${p}`).join('; ');
  return String(value);
}

/**
 * Read "lat, lng" (comma or space separated, decimal degrees) and return it in one
 * form, "lat, lng" with at most six decimals (about 0.1 m). Null when it is not a
 * point on Earth.
 */
export function parseGps(raw: string): string | null {
  const m = /^\s*([-+]?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*([-+]?\d{1,3}(?:\.\d+)?)\s*$/.exec(raw);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const fmt = (n: number) => String(Number(n.toFixed(6)));
  return `${fmt(lat)}, ${fmt(lng)}`;
}

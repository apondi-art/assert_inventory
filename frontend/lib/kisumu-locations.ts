// eslint-disable-next-line @typescript-eslint/no-require-imports
const { KenyaAdministrativeDivisions } = require('kenya-administrative-divisions');

const _all: any[] = new KenyaAdministrativeDivisions().getAll();
const _kisumu = _all.find((c) => c.county_name === 'Kisumu');

export interface SubCounty {
  name: string;
  wards: string[];
}

export const KISUMU_SUB_COUNTIES: SubCounty[] = (_kisumu?.constituencies ?? []).map(
  (c: any) => ({ name: c.constituency_name, wards: c.wards })
);

export const KISUMU_VILLAGE_SUGGESTIONS: string[] = [
  // Nyakach
  'Sondu', 'Ojola', 'Got Rateng', 'Awach', 'Ramba', 'Pala', 'Kabunde',
  'Nyamarimba', 'Nyakach', 'Kabonyo', 'Kanyagwal', 'Nyangweso',
  // Kisumu Central
  'Milimani', 'Kondele', 'Migosi', 'Nyalenda', 'Bandani', 'Otonglo',
  'Shauri Moyo', 'Kaloleni', 'Kibuye', 'Tom Mboya Estate', 'Railways',
  // Kisumu East
  'Manyatta', 'Manyatta Arab', 'Kajulu', 'Kolwa', 'Nyalenda A',
  'Pandpieri', 'Arina', 'Kasule',
  // Kisumu West
  'Obunga', 'Mamboleo', 'Riat', 'Kanyakwar', 'Nyawita', 'Dunga',
  'Kibos', 'Nyamasaria',
  // Seme
  'Seme', 'Kowuor', 'Usenge',
  // Nyando
  'Ahero', 'Awasi', 'Onjiko', 'Kobura',
  // Muhoroni
  'Muhoroni', 'Miwani', 'Chemelil', 'Fort Ternan', 'Ombeyi',
];

export function getWardsForSubCounty(subCountyName: string): string[] {
  return KISUMU_SUB_COUNTIES.find(sc => sc.name === subCountyName)?.wards ?? [];
}

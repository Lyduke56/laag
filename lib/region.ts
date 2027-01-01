// Where the planner works. Region 7 (Central Visayas) is Cebu and Bohol; Siquijor and Negros Oriental
// moved to the Negros Island Region in 2024. Positions were checked against PSA barangay boundaries.
import type { Point } from './types';

export const REGION = { name: 'Region 7', places: 'Cebu and Bohol', south: 9.38, west: 123.15, north: 11.5, east: 124.72 };
/** Which side of the strait a point is on. */
export const isBohol = (p: Point) => p.lat < 10.25 && p.lng > 123.68 && !(p.lat > 9.93 && p.lng < 123.72);
/** The corners the map opens on. */
export const HOME: [number, number][] = [[9.45, 123.28], [11.32, 124.62]];

/** Searchable, and drawn on the map when it has a sticker. */
export type Landmark = [name: string, area: string, lat: number, lng: number, sticker?: string];
export const SPOTS: Landmark[] = [
  ['Alona Beach', 'Panglao, Bohol', 9.5487, 123.7735, 'beach'], ['Cebu IT Park', 'Lahug and Apas, Cebu City', 10.3303, 123.9067, 'city'],
  ['Panagsama Beach', 'Moalboal, Cebu', 9.9475, 123.3690, 'turtle'], ['Chocolate Hills', 'Carmen, Bohol', 9.7975, 124.1680, 'hills'],
  ['Oslob Whale Sharks', 'Tan-awan, Oslob', 9.4640, 123.3790, 'whale'], ['Kawasan Falls', 'Badian, Cebu', 9.8080, 123.3740, 'falls'],
  ['Kota Beach', 'Santa Fe, Bantayan Island', 11.1500, 123.8010, 'beach'], ['Malapascua Island', 'Daanbantayan, Cebu', 11.3330, 124.1150, 'shark'],
  ['Tarsier Sanctuary', 'Corella, Bohol', 9.6930, 123.9540, 'tarsier'], ["Magellan's Cross and Basilica", 'Downtown Cebu City', 10.2935, 123.9020, 'church'],
  ['Mactan-Cebu Airport', 'Lapu-Lapu City', 10.3133, 123.9827, 'plane'], ['Loboc River', 'Loboc, Bohol', 9.6383, 124.0348, 'raft'],
  ['Osmeña Peak', 'Dalaguete, Cebu', 9.8215, 123.4480, 'peak'], ['Temple of Leah', 'Busay, Cebu City', 10.3700, 123.8700, 'temple'],
  ['Sirao Garden', 'Sirao, Cebu City', 10.4056, 123.8688, 'flowers'], ['Anda Beach', 'Anda, Bohol', 9.7440, 124.5760, 'beach'],
  ['Santiago Bay', 'San Francisco, Camotes Islands', 10.6400, 124.3290, 'beach'], ['Carcar Lechon Market', 'Carcar, Cebu', 10.1065, 123.6405, 'lechon'],
  ['Can-umantad Falls', 'Candijay, Bohol', 9.8380, 124.4210, 'falls'], ['Baclayon Church', 'Baclayon, Bohol', 9.6228, 123.9120, 'church'],
  ['Mactan Shrine', 'Lapu-Lapu City', 10.3107, 124.0153, 'shield'], ['Hinagdanan Cave', 'Dauis, Bohol', 9.6255, 123.8010, 'cave'],
  ['Simala Shrine', 'Sibonga, Cebu', 9.9780, 123.5980, 'church'], ['Tumalog Falls', 'Oslob, Cebu', 9.4860, 123.3720, 'falls'],
  ['Bohol-Panglao Airport', 'Panglao, Bohol', 9.5710, 123.7710, 'plane'], ['White Beach, Basdaku', 'Saavedra, Moalboal', 9.9870, 123.3710, 'beach'],
  ['Sumilon Island', 'Oslob, Cebu', 9.4320, 123.3890, 'beach'],
  ['Ayala Center Cebu', 'Cebu Business Park', 10.3178, 123.9054], ['SM City Cebu', 'Mabolo, Cebu City', 10.3116, 123.9180], ['SM Seaside City', 'South Road Properties, Cebu City', 10.2817, 123.8803],
  ['Fuente Osmeña Circle', 'Cebu City', 10.3099, 123.8931], ['Colon Street', 'Downtown Cebu City', 10.2963, 123.9007], ['Pier 1', 'Cebu City, ferries to Bohol', 10.2925, 123.9072],
  ['Cebu South Bus Terminal', 'N. Bacalso Avenue, Cebu City', 10.2983, 123.8930], ['CIT-U', 'N. Bacalso Avenue, Cebu City', 10.2945, 123.8811], ['Tops Lookout', 'Busay, Cebu City', 10.3778, 123.8708],
  ['Mactan Newtown', 'Lapu-Lapu City', 10.3090, 124.0110], ['Olango Island', 'Lapu-Lapu City', 10.2640, 124.0510], ['10,000 Roses', 'Cordova, Cebu', 10.2520, 123.9420],
  ['Santa Fe Port', 'Bantayan Island', 11.1600, 123.8060], ['Tagbilaran Port', 'Tagbilaran City', 9.6478, 123.8490], ['Dumaluan Beach', 'Bolod, Panglao', 9.5570, 123.8050], ['Doljo Beach', 'Panglao, Bohol', 9.5900, 123.7210],
];
/** The places offered on the first screen. */
export const TOUR = ['Alona Beach', 'Panagsama Beach', 'Kota Beach', 'Oslob Whale Sharks', 'Malapascua Island', 'Anda Beach'].map(n => SPOTS.find(s => s[0] === n)!);

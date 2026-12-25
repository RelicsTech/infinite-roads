import type { Rng } from '../core/util';
import type { World } from './world';
import type { ChunkCtx } from './chunk';
export interface RoadSpec {
  hw: number; lanes: number; style: number; surf: number; cen: number; edg: number; curb: boolean; walk: number; shoulder: number; limit: number; bank?: number; walkL?: number; median?: number; /** Width of the kerbside strip taken by parked cars, inside hw. */ park?: number;
}
export interface TurnSpec { r: [number, number]; ang: [number, number]; straight: [number, number]; max: number }
export interface SectionType {
  id: string; w: number; len: [number, number]; road: RoadSpec; turn: TurnSpec; junction?: number; tunnel?: boolean; bridge?: boolean; name?: boolean; after?: string[]; min?: number;
  build: (c: ChunkCtx) => void;
}
export interface Biome {
  id: string; name: string; place: string; blurb: string; country: 'ru' | 'us' | 'eu' | 'city'; mph?: boolean; winter: boolean; lat: number; decl: number; light: [number, number, number];
  weathers: string[]; defaultWeather: string; defaultTime: number; sections: SectionType[]; seed: number; viewScale: number;
  base: (x: number, z: number) => number; peaks?: (x: number, z: number) => number; slope?: number; flat: number; blend: number; grade: number; hill: number;
  forest: (x: number, z: number) => number; crop: (x: number, z: number) => number; dirt?: (x: number, z: number) => number;
  trees: [string, number][]; treeDensity: number; fieldTrees: number; clear: number; under?: [string, number][];
  terr: { lay: [number, number, number, number]; a: number; b: number; crop: number; cropLay: number }; grass: { density: number; a: number; b: number; h: number; dry: number };
  traffic: { density: number; models: [string, number][]; speed: number }; names: (r: Rng) => string; route: (r: Rng) => string; peds: number; parked: string[]; ambience: string; skyGlow: number; grade3: { sat: number; con: number; tint: [number, number, number]; shadow: [number, number, number] };
  setup?: (w: World) => void; river?: number;
}

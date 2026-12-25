import type { Quality } from './engine';
import type { Options } from './drive';
import type { Levels } from '../audio/audio';
import { PRESETS } from './presets';
export interface Settings { preset: string; gfx: Quality; res: string; audio: Levels & { muteAway: boolean }; drive: Options & { autoStart: boolean; lookSens: number; invertY: boolean; startAuto: boolean }; hud: { show: boolean; speed: boolean; rpm: boolean; clock: boolean; score: boolean; status: boolean; route: boolean; hints: boolean; fps: boolean; gpu: boolean; scale: number }; scoring: boolean; unlockAll: boolean }
export interface Session { map: string; seed: number; s: number; car: string; col: number; weather: string; time: number; trip: number; score: number; fuel: number; at: number }
export interface Stats { dist: number; time: number; points: number; bestClean: number; bestScore: number; bestTrip: number; top: number; crashes: number; reds: number; reds0: number; drives: number; night: number; rain: number; snow: number; fog: number; maps: Record<string, number>; cars: Record<string, number>; places: Record<string, string[]>; sections: Record<string, string[]>; ach: Record<string, number>; day: string; daily: number[]; dailyDone: number }
export interface SaveData { v: number; settings: Settings; stats: Stats; session: Session | null; pick: { map: string; car: string; col: Record<string, number>; weather: string; time: number; dyn: boolean; seed: number; density: number }; seen: boolean }
export const defaults = (): Settings => ({
  preset: 'verylow', gfx: { ...PRESETS.verylow }, res: 'native', audio: { master: .8, engine: .8, env: .8, weather: .85, controls: .7, music: .45, muteAway: true },
  drive: { arcade: false, abs: true, tcs: true, esp: true, steer: 1, help: .5, headMotion: .8, lookCorner: true, clock: 20, dynWeather: true, fuel: true, mph: 'auto', density: 1, peds: 1, fov: 62, autoStart: true, lookSens: 1, invertY: false, startAuto: true },
  hud: { show: true, speed: true, rpm: true, clock: true, score: true, status: true, route: true, hints: true, fps: false, gpu: false, scale: 1 }, scoring: true, unlockAll: false });
export const freshStats = (): Stats => ({ dist: 0, time: 0, points: 0, bestClean: 0, bestScore: 0, bestTrip: 0, top: 0, crashes: 0, reds: 0, reds0: 0, drives: 0, night: 0, rain: 0, snow: 0, fog: 0, maps: {}, cars: {}, places: {}, sections: {}, ach: {}, day: '', daily: [0, 0, 0], dailyDone: 0 });
export const freshSave = (): SaveData => ({ v: 1, settings: defaults(), stats: freshStats(), session: null, pick: { map: 'soviet', car: 'sov', col: {}, weather: '', time: -1, dyn: true, seed: 7, density: 1 }, seen: false });
const KEY = 'infinite-roads'; const merge = (a: any, b: any): any => { if (b === undefined || b === null) return a; if (typeof a !== 'object' || a === null || Array.isArray(a)) return typeof a === typeof b || a === null ? b : a; const o: any = { ...b }; for (const k in a) o[k] = merge(a[k], b[k]); return o; };
/** localStorage with graceful fallbacks: private windows and sandboxes simply forget between visits. */
export class Store {
  data: SaveData; ok = true; first = false;
  constructor() { let raw: any = null; try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { this.ok = false; } this.first = !raw; const f = freshSave(); this.data = raw && raw.v === 1 ? merge(f, raw) : f; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.ok = true; } catch { this.ok = false; } }
  /** Wipes the driving record; graphics, audio and controls stay as they are. */
  resetProgress() { const s = this.data.settings; this.data = { ...freshSave(), settings: { ...s, unlockAll: false }, seen: true }; this.save(); }
}

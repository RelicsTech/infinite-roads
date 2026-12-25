import type { Quality } from './engine';
const b: Quality = { scale: 1, aa: 'taa', ao: 10, ssr: 28, vol: 1, bloom: 1, mblur: 0, dof: 0, post: true, brightness: 1, contrast: 1, tex: 1024, roadTex: 2048, aniso: 8, shadow: 2048, shadowDist: 220, view: 900, detail: 1, veg: 1, grass: 1, particles: 1, parallax: true, leaf: 512, fov: 62, fps: 0, vsync: true, adaptive: false, mirrors: 1, weatherFx: true, refl: 1 };
export const PRESETS: Record<string, Quality> = {
  verylow: { ...b, scale: .65, aa: 'off', ao: 0, ssr: 0, vol: 0, bloom: 0, tex: 256, roadTex: 512, aniso: 1, shadow: 0, shadowDist: 60, view: 380, detail: .25, veg: .3, grass: 0, particles: .3, parallax: false, leaf: 256, mirrors: .5, refl: 0 },
  low: { ...b, scale: .8, aa: 'fxaa', ao: 0, ssr: 0, vol: .5, bloom: .7, tex: 512, roadTex: 1024, aniso: 2, shadow: 1024, shadowDist: 110, view: 520, detail: .5, veg: .5, grass: .3, particles: .5, parallax: false, leaf: 256, mirrors: .5, refl: 0 },
  medium: { ...b, scale: .9, ao: 6, ssr: 14, tex: 512, roadTex: 1024, aniso: 4, shadow: 1024, shadowDist: 160, view: 700, detail: .75, veg: .75, grass: .6, particles: .75 },
  high: { ...b }, ultra: { ...b, ao: 14, ssr: 40, roadTex: 4096, aniso: 16, shadow: 4096, shadowDist: 280, view: 1150, detail: 1.35, veg: 1.3, grass: 1.5, particles: 1.4, leaf: 1024, refl: 2 },
  cinematic: { ...b, scale: 1.25, ao: 16, ssr: 48, tex: 2048, roadTex: 4096, aniso: 16, shadow: 4096, shadowDist: 340, view: 1400, detail: 1.7, veg: 1.6, grass: 2, particles: 1.8, leaf: 1024, mblur: .5, dof: .35, refl: 2 },
};

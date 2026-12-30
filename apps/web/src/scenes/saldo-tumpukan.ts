import type { garis } from './ikon'

/** Middle, diameter and turn in units of the drawing; `y` counts from the bottom of the section. */
export type Letak = readonly [x: number, y: number, diameter: number, turn: number]

export interface Isi {
  icon: keyof typeof garis | null
  /** Number of the `--color-saldo-ball-*` token. */
  tone: 1 | 2 | 3 | 4 | 5
  laptop: Letak | null
  phone: Letak | null
}

export const tumpukan: readonly Isi[] = [
  { icon: 'utensils', tone: 1, laptop: [22, 56, 124, -25], phone: [15, 38, 88, -25] },
  { icon: 'clapperboard', tone: 4, laptop: [1391, 77, 166, 12], phone: [279, 43, 98, 12] },
  { icon: 'coffee', tone: 2, laptop: [266, 70, 152, -1], phone: [134, 38, 88, -1] },
  { icon: 'zap', tone: 5, laptop: [1223, 70, 152, -14], phone: [371, 82, 98, -14] },
  { icon: 'shopping-bag', tone: 3, laptop: [428, 58, 128, 23], phone: [201, 113, 108, 23] },
  { icon: 'car', tone: 1, laptop: [1093, 30, 72, 10], phone: [74, 120, 110, 10] },
  { icon: 'utensils', tone: 4, laptop: [973, 46, 104, -3], phone: [296, 123, 62, -3] },
  { icon: 'clapperboard', tone: 3, laptop: [665, 29, 70, -16], phone: [349, 166, 72, -16] },
  { icon: 'coffee', tone: 1, laptop: [553, 34, 80, 21], phone: [261, 172, 56, 21] },
  { icon: 'zap', tone: 4, laptop: [139, 44, 100, 8], phone: [142, 179, 66, 8] },
  { icon: 'shopping-bag', tone: 2, laptop: [812, 36, 84, -5], phone: [11, 180, 58, -5] },
  { icon: 'car', tone: 1, laptop: [103, 133, 90, -18], phone: [206, 203, 68, -18] },
  { icon: 'utensils', tone: 4, laptop: [16, 164, 90, 19], phone: [87, 201, 50, 19] },
  { icon: null, tone: 2, laptop: [890, 12, 36, 0], phone: [381, 228, 24, 0] },
  { icon: null, tone: 5, laptop: [722, 10, 32, 0], phone: [385, 202, 26, 0] },
  { icon: null, tone: 3, laptop: [739, 43, 40, 0], phone: [52, 207, 20, 0] },
  { icon: null, tone: 1, laptop: [876, 45, 32, 0], phone: [255, 214, 26, 0] },
  { icon: null, tone: 4, laptop: [1050, 67, 40, 0], phone: [361, 213, 22, 0] },
  { icon: null, tone: 3, laptop: [615, 52, 38, 0], phone: [29, 221, 28, 0] },
  { icon: 'clapperboard', tone: 1, laptop: [1111, 88, 48, -22], phone: [161, 226, 32, -22] },
  { icon: null, tone: 4, laptop: [900, 70, 36, 0], phone: [59, 231, 26, 0] },
  { icon: null, tone: 2, laptop: [505, 56, 22, 0], phone: [3, 219, 18, 0] },
  { icon: 'shopping-bag', tone: 1, laptop: [171, 108, 40, -11], phone: null },
  { icon: 'car', tone: 4, laptop: [357, 107, 42, -24], phone: null },
  { icon: null, tone: 2, laptop: [1303, 130, 38, 0], phone: [343, 226, 20, 0] },
  { icon: null, tone: 5, laptop: [707, 61, 30, 0], phone: [239, 234, 20, 0] },
  { icon: null, tone: 3, laptop: [198, 136, 32, 0], phone: null },
  { icon: null, tone: 1, laptop: [167, 153, 36, 0], phone: null },
  { icon: 'shopping-bag', tone: 4, laptop: [1426, 176, 42, 11], phone: null },
  { icon: null, tone: 3, laptop: [857, 69, 24, 0], phone: null },
  { icon: null, tone: 1, laptop: [1331, 158, 34, 0], phone: null },
  { icon: null, tone: 4, laptop: [1375, 175, 32, 0], phone: null },
  { icon: null, tone: 2, laptop: [516, 79, 26, 0], phone: null },
  { icon: null, tone: 1, laptop: [74, 188, 32, 0], phone: null },
  { icon: null, tone: 4, laptop: [762, 66, 22, 0], phone: null },
  { icon: null, tone: 2, laptop: [1070, 99, 32, 0], phone: null },
  { icon: null, tone: 5, laptop: [1030, 95, 26, 0], phone: null },
  { icon: null, tone: 3, laptop: [640, 71, 22, 0], phone: null },
  { icon: 'clapperboard', tone: 2, laptop: null, phone: [304, 214, 58, 6] },
  { icon: 'coffee', tone: 4, laptop: null, phone: [122, 226, 32, 15] },
]

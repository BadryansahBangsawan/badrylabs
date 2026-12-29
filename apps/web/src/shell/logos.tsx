import type { AppSlug } from '@badrylabs/contract'
import type { ReactNode } from 'react'

/** The real marks of the products on a 30 px tile, as in the drawing. CatatBerkas has none yet. */
const marks: Record<AppSlug, { tile: string; mark: ReactNode }> = {
  catatkerja: {
    tile: '#FFFFFF',
    mark: (
      <>
        <path
          d="M17.23 10.31C14.75 8.23 11.08 8.45 8.86 10.8C6.63 13.16 6.63 16.84 8.86 19.2C11.08 21.55 14.75 21.77 17.23 19.69"
          stroke="#2563EB"
          fill="none"
          strokeWidth="2.72"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.62 14.66L15 17.04L22.82 9.22"
          stroke="#2563EB"
          fill="none"
          strokeWidth="2.72"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.93 17.04L22.31 21.16"
          stroke="#0F172A"
          fill="none"
          strokeWidth="2.72"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  catatsaldo: {
    tile: '#17140F',
    mark: (
      <>
        <path
          d="M2.46 16.7L10.33 16.7C16.19 16.7 14.78 20.68 20.64 20.68L26.31 20.68C28.75 15.82 27.81 9.95 23.98 6.08C20.15 2.22 14.28 1.24 9.4 3.65C4.52 6.06 1.73 11.31 2.46 16.7Z"
          fill="#EFC27E"
        />
        <path
          d="M2.83 18.46L9.36 18.46C15.22 18.46 13.81 22.44 19.67 22.44L25.24 22.44C22.39 26.36 17.55 28.31 12.79 27.46C8.02 26.61 4.15 23.12 2.83 18.46Z"
          fill="#F5EFE4"
        />
        <path
          d="M10.08 11.48C10.08 12.84 10.87 13.95 11.84 13.95C12.81 13.95 13.59 12.84 13.59 11.48C13.59 10.13 12.81 9.02 11.84 9.02C10.87 9.02 10.08 10.13 10.08 11.48Z"
          fill="#17140F"
        />
        <path
          d="M16.41 11.48C16.41 12.84 17.19 13.95 18.16 13.95C19.13 13.95 19.92 12.84 19.92 11.48C19.92 10.13 19.13 9.02 18.16 9.02C17.19 9.02 16.41 10.13 16.41 11.48Z"
          fill="#17140F"
        />
      </>
    ),
  },
  catatberkas: {
    tile: '#D9DADD',
    mark: (
      <>
        <path
          transform="translate(8 8)"
          d="M11.67 11.67C11.98 11.67 12.27 11.54 12.49 11.32C12.71 11.11 12.83 10.81 12.83 10.5L12.83 4.67C12.83 4.02 12.31 3.5 11.67 3.5L7.06 3.5C6.66 3.5 6.29 3.31 6.07 2.98L5.6 2.27C5.38 1.95 5.02 1.75 4.63 1.75L2.33 1.75C2.02 1.75 1.73 1.87 1.51 2.09C1.29 2.31 1.17 2.61 1.17 2.92L1.17 10.5C1.17 10.81 1.29 11.11 1.51 11.32C1.73 11.54 2.02 11.67 2.33 11.67L11.67 11.67Z"
          fill="none"
          stroke="#0A0A0B"
          strokeWidth="1.17"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
  },
  pairdraw: {
    tile: '#FF5B2E',
    mark: (
      <>
        <path
          d="M5.88 17.86L12.32 17.86L12.32 24.3L5.88 24.3L5.88 17.86ZM8.02 20.01L8.02 22.15L10.17 22.15L10.17 20.01L8.02 20.01Z"
          fill="#FFFFFF"
          fillRule="evenodd"
        />
        <path
          d="M8.02 17.86C8.02 12.53 12.35 8.2 17.68 8.2L17.68 10.35C13.53 10.35 10.17 13.71 10.17 17.86L8.02 17.86Z"
          fill="#FFFFFF"
        />
        <path
          d="M24.12 9.28C24.12 11.25 22.52 12.85 20.54 12.85C18.57 12.85 16.97 11.25 16.97 9.28C16.97 7.3 18.57 5.7 20.54 5.7C22.52 5.7 24.12 7.3 24.12 9.28Z"
          fill="#FFFFFF"
        />
      </>
    ),
  },
  awet: {
    tile: '#141512',
    mark: (
      <>
        <path
          d="M7.13 8.93C7.67 8.93 8.11 9.37 8.11 9.91L8.11 15.98C8.11 17.62 9.43 18.94 11.06 18.94C12.69 18.94 14.02 17.62 14.02 15.98L14.02 9.91C14.02 9.37 14.46 8.93 15 8.93C15.54 8.93 15.98 9.37 15.98 9.91L15.98 15.98C15.98 17.62 17.31 18.94 18.94 18.94C20.57 18.94 21.89 17.62 21.89 15.98L21.89 9.91C21.89 9.37 22.33 8.93 22.88 8.93C23.42 8.93 23.86 9.37 23.86 9.91L23.86 15.98C23.86 18.79 21.58 21.07 18.77 21.07L11.23 21.07C8.42 21.07 6.14 18.79 6.14 15.98L6.14 9.91C6.14 9.37 6.58 8.93 7.13 8.93Z"
          fill="#FFFFFF"
        />
        <path
          d="M8.03 13.2L14.1 13.2L14.1 15.98C14.1 17.66 12.74 19.02 11.06 19.02C9.39 19.02 8.03 17.66 8.03 15.98L8.03 13.2Z"
          fill="#9ADFE2"
        />
        <path
          d="M15.98 15.98C15.98 17.62 17.31 18.94 18.94 18.94C20.57 18.94 21.89 17.62 21.89 15.98C21.89 14.35 20.57 13.03 18.94 13.03C17.31 13.03 15.98 14.35 15.98 15.98Z"
          fill="#FF5A1F"
        />
      </>
    ),
  },
}

/** `polos` leaves out the tile, for a scene that already has its colour. */
export function ProductLogo({ slug, polos = false }: { slug: AppSlug; polos?: boolean }) {
  const { tile, mark } = marks[slug]
  return (
    <svg
      viewBox={polos ? '5 0 20 30' : '0 0 30 30'}
      className={polos ? 'logo-produk logo-polos' : 'logo-produk'}
      style={{ background: polos ? undefined : tile }}
      aria-hidden="true"
    >
      {mark}
    </svg>
  )
}

const LETTER =
  'M10.55 8.02L31.22 8.02C36.11 8.02 40.08 11.98 40.08 16.88C40.08 21.77 36.11 25.73 31.22 25.73L22.36 25.73L22.36 27.42L34.59 27.42C39.49 27.42 43.45 31.39 43.45 36.28C43.45 41.17 39.49 45.14 34.59 45.14L10.55 45.14L10.55 8.02ZM31.22 11.81C28.42 11.81 26.16 14.08 26.16 16.88C26.16 19.67 28.42 21.94 31.22 21.94C34.01 21.94 36.28 19.67 36.28 16.88C36.28 14.08 34.01 11.81 31.22 11.81ZM34.59 31.22C31.8 31.22 29.53 33.49 29.53 36.28C29.53 39.08 31.8 41.34 34.59 41.34C37.39 41.34 39.66 39.08 39.66 36.28C39.66 33.49 37.39 31.22 34.59 31.22Z'

/**
 * The B from the final brand files. Its upper hole is empty while the ball is out; `data-utuh`
 * is the dot that fills it again in the last scene.
 */
export function SmallB() {
  return (
    <svg viewBox="10 8 34 38" className="b-kecil" aria-hidden="true">
      <path d={LETTER} fill="currentColor" fillRule="evenodd" />
      <circle cx="34.59" cy="36.28" r="5.07" className="b-kecil-titik" />
      <circle cx="31.22" cy="16.88" r="5.07" className="b-kecil-titik" data-utuh="" />
    </svg>
  )
}

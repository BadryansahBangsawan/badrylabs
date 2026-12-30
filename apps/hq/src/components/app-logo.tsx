import type { AppSlug } from '@badrylabs/contract'
import type { ReactNode } from 'react'

/** The products' own marks, exported from design/dasbor.fig; CatatBerkas from its own logo files. */
const MARKS: Record<AppSlug, ReactNode> = {
  catatkerja: (
    <>
      <path fill="#fff" d="M0 0h52v52H0z" />
      <g fill="none" strokeWidth="4.71" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="#2563EB">
          <path d="M29.87 17.87C25.57 14.27 19.2 14.64 15.35 18.73C11.5 22.81 11.5 29.19 15.35 33.27C19.2 37.36 25.57 37.73 29.87 34.13" />
          <path d="M21.88 25.41L26 29.53L39.55 15.99" />
        </g>
        <path stroke="#0F172A" d="M34.54 29.53L38.66 36.68" />
      </g>
    </>
  ),
  catatsaldo: (
    <>
      <path fill="#17140F" d="M0 0h52v52H0z" />
      <path
        fill="#EFC27E"
        d="M4.26 28.95L17.9 28.95C28.06 28.95 25.62 35.85 35.78 35.85L45.6 35.85C49.83 27.43 48.21 17.24 41.57 10.55C34.93 3.86 24.75 2.16 16.3 6.33C7.84 10.5 3 19.6 4.26 28.95Z"
      />
      <path
        fill="#F5EFE4"
        d="M4.9 31.99L16.22 31.99C26.38 31.99 23.94 38.9 34.1 38.9L43.75 38.9C38.81 45.69 30.43 49.07 22.16 47.6C13.89 46.13 7.19 40.07 4.9 31.99Z"
      />
      <g fill="#17140F">
        <ellipse cx="20.52" cy="19.91" rx="3.05" ry="4.27" />
        <ellipse cx="31.48" cy="19.91" rx="3.05" ry="4.27" />
      </g>
    </>
  ),
  // The cut for small sizes: most tiles here are 24 to 44 px.
  catatberkas: (
    <g transform="scale(.203125)">
      <path fill="#161617" d="M0 0h256v256H0z" />
      <path
        fill="#F5F5F7"
        fillRule="evenodd"
        d="M48 58A32 32 0 0 1 80 26H176A32 32 0 0 1 208 58V136H186C138 136 150 102 102 102H48ZM87 66A15 20 0 0 0 117 66A15 20 0 0 0 87 66ZM139 66A15 20 0 0 0 169 66A15 20 0 0 0 139 66Z"
      />
      <path
        fill="#0071E3"
        d="M28 150A26 26 0 0 1 54 124H90C138 124 126 158 174 158H202A26 26 0 0 1 228 184V198A32 32 0 0 1 196 230H60A32 32 0 0 1 28 198Z"
      />
    </g>
  ),
  pairdraw: (
    <>
      <path fill="#FF5B2E" d="M0 0h52v52H0z" />
      <g fill="#fff">
        <path d="M10.19 30.96L21.35 30.96L21.35 42.12L10.19 42.12L10.19 30.96ZM13.91 34.68L13.91 38.4L17.63 38.4L17.63 34.68L13.91 34.68Z" />
        <path d="M13.91 30.96C13.91 26.52 15.67 22.26 18.81 19.12C21.95 15.98 26.21 14.22 30.65 14.22L30.65 17.94C23.46 17.94 17.63 23.77 17.63 30.96L13.91 30.96Z" />
        <circle cx="35.61" cy="16.08" r="6.2" />
      </g>
    </>
  ),
  awet: (
    <>
      <path fill="#141512" d="M0 0h52v52H0z" />
      <path
        fill="#fff"
        d="M12.35 15.48C13.29 15.48 14.06 16.24 14.06 17.18L14.06 27.71C14.06 30.53 16.35 32.83 19.18 32.83C22 32.83 24.29 30.53 24.29 27.71L24.29 17.18C24.29 16.24 25.06 15.48 26 15.48C26.94 15.48 27.71 16.24 27.71 17.18L27.71 27.71C27.71 30.53 30 32.82 32.83 32.82C35.65 32.82 37.94 30.53 37.94 27.71L37.94 17.18C37.94 16.24 38.71 15.48 39.65 15.48C40.59 15.48 41.36 16.24 41.36 17.18L41.36 27.71C41.36 30.04 40.43 32.29 38.77 33.94C37.12 35.59 34.88 36.52 32.54 36.52L19.46 36.52C17.12 36.52 14.88 35.59 13.23 33.94C11.57 32.29 10.64 30.04 10.64 27.71L10.64 17.18C10.64 16.73 10.82 16.3 11.14 15.98C11.46 15.66 11.9 15.48 12.35 15.48Z"
      />
      <path
        fill="#9ADFE2"
        d="M13.91 22.87L24.44 22.87L24.44 27.71C24.44 30.61 22.08 32.97 19.18 32.97C16.27 32.97 13.91 30.61 13.91 27.71L13.91 22.87Z"
      />
      <circle fill="#FF5A1F" cx="32.83" cy="27.71" r="5.11" />
    </>
  ),
}

/** Size and rounding come from the caller. */
export function AppLogo({ app, className }: { app: AppSlug; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden ${className}`}
    >
      <svg viewBox="0 0 52 52" className="size-full" aria-hidden="true">
        {MARKS[app]}
      </svg>
    </span>
  )
}

/** The B of badry.labs on its own ink circle, as in the drawing. */
export function BrandMark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 44 44" className={className} aria-hidden="true">
      <circle cx="22" cy="22" r="22" fill="#0A0A0B" />
      <g transform="translate(5 5)">
        <path
          fill="#F4F4F5"
          d="M6.64 5.05L19.66 5.05C22.74 5.05 25.23 7.54 25.23 10.63C25.23 13.71 22.74 16.2 19.66 16.2L14.08 16.2L14.08 17.27L21.78 17.27C24.86 17.27 27.36 19.76 27.36 22.84C27.36 25.92 24.86 28.42 21.78 28.42L6.64 28.42L6.64 5.05ZM19.66 7.44C17.9 7.44 16.47 8.86 16.47 10.63C16.47 12.39 17.9 13.81 19.66 13.81C21.42 13.81 22.84 12.39 22.84 10.63C22.84 8.86 21.42 7.44 19.66 7.44ZM21.78 19.66C20.02 19.66 18.59 21.08 18.59 22.84C18.59 24.6 20.02 26.03 21.78 26.03C23.54 26.03 24.97 24.6 24.97 22.84C24.97 21.08 23.54 19.66 21.78 19.66Z"
        />
        <circle fill="#FF5A1F" cx="19.66" cy="10.63" r="3.19" />
        <circle fill="#FF5A1F" cx="21.78" cy="22.84" r="3.19" />
      </g>
    </svg>
  )
}

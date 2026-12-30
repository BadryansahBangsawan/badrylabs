/** Who moves the ball, and what may take it over. */
export type State =
  /** the opening plays */
  | 'membuka'
  /** follows the scroll along the path */
  | 'mengikuti'
  /** the visitor holds it */
  | 'dipegang'
  /** flies and bounces by itself */
  | 'dilempar'
  /** a spring brings it back to the path */
  | 'pulang'
  /** one arc across a long jump of the page */
  | 'melompat'
  /** part of an object, moved by the keyboard */
  | 'terpasang'

export type Event =
  | 'pegang'
  | 'lepas'
  | 'gulir'
  /** the page jumped more than two screens */
  | 'loncat'
  | 'lelah'
  | 'sampai'
  | 'pasang'
  /** let go without a throw */
  | 'kembali'
  /** leaps to a station in its own time */
  | 'berangkat'

const table: Record<State, Partial<Record<Event, State>>> = {
  membuka: {
    pegang: 'dipegang',
    gulir: 'pulang',
    loncat: 'melompat',
    lepas: 'pulang',
    sampai: 'mengikuti',
  },
  mengikuti: {
    pegang: 'dipegang',
    lepas: 'dilempar',
    loncat: 'melompat',
    pasang: 'terpasang',
    kembali: 'pulang',
    berangkat: 'melompat',
  },
  dipegang: { lepas: 'dilempar', kembali: 'pulang', berangkat: 'melompat' },
  dilempar: {
    pegang: 'dipegang',
    lepas: 'dilempar',
    gulir: 'pulang',
    lelah: 'pulang',
    loncat: 'melompat',
    pasang: 'terpasang',
    kembali: 'pulang',
    berangkat: 'melompat',
  },
  pulang: {
    pegang: 'dipegang',
    lepas: 'dilempar',
    sampai: 'mengikuti',
    loncat: 'melompat',
    pasang: 'terpasang',
    berangkat: 'melompat',
  },
  melompat: { pegang: 'dipegang', sampai: 'mengikuti', kembali: 'pulang', berangkat: 'melompat' },
  terpasang: {
    pegang: 'dipegang',
    lepas: 'dilempar',
    gulir: 'pulang',
    sampai: 'mengikuti',
    loncat: 'melompat',
    kembali: 'pulang',
    berangkat: 'melompat',
  },
}

/** The next state; an event that means nothing now changes nothing. */
export const next = (state: State, event: Event): State => table[state][event] ?? state

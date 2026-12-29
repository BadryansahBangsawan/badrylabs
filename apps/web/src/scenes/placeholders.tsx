import type { CSSProperties } from 'react'

type Spot = [x: number, y: number, size: number]

interface Placeholder {
  id: string
  bar: string
  name: string
  colour: string
  ball?: string
  /** Where the drawing puts the ball: 1440 by 900 on a laptop, 390 by 844 on a phone. */
  laptop: Spot
  phone: Spot
}

const scenes: Placeholder[] = [
  {
    id: 'catatsaldo',
    bar: 'saldo',
    name: 'CatatSaldo',
    colour: 'var(--color-saldo)',
    laptop: [544, 740, 92],
    phone: [268, 564, 48],
  },
  {
    id: 'catatberkas',
    bar: 'berkas',
    name: 'CatatBerkas',
    colour: 'var(--color-berkas)',
    laptop: [812, 610, 172],
    phone: [146, 699, 98],
  },
  {
    id: 'pairdraw',
    bar: 'pairdraw',
    name: 'Pairdraw',
    colour: 'var(--color-pairdraw)',
    ball: '#ffffff',
    laptop: [1062, 236, 240],
    phone: [228, 520, 114],
  },
  {
    id: 'awet',
    bar: 'awet',
    name: 'Awet',
    colour: 'var(--color-awet)',
    laptop: [1256, 406, 128],
    phone: [307, 440, 72],
  },
  {
    id: 'yang-lain',
    bar: 'lain',
    name: 'Yang lain',
    colour: 'var(--color-others)',
    laptop: [72, 310, 76],
    phone: [20, 232, 42],
  },
  {
    id: 'garis',
    bar: 'garis',
    name: 'Garis',
    colour: 'var(--color-opening-line)',
    laptop: [1256, 734, 68],
    phone: [318, 674, 44],
  },
  {
    id: 'sakelar',
    bar: 'sakelar',
    name: 'Sakelar',
    colour: 'var(--color-switch)',
    laptop: [96, 332, 252],
    phone: [29, 473, 114],
  },
  {
    id: 'penutup',
    bar: 'gelap',
    name: 'Penutup',
    colour: 'var(--color-opening)',
    laptop: [784, 708, 76],
    phone: [20, 703, 46],
  },
]

const spot = ([x, y, size]: Spot, width: number, height: number, name: string) => ({
  [`--${name}-x`]: x / (width - size),
  [`--${name}-y`]: y / (height - size),
  [`--${name}-d`]: size,
})

/** Scenes 3 to 10 until their markup lands: the right world, the right height, the ball at rest. */
export function Placeholders() {
  return scenes.map((scene) => (
    <section
      key={scene.id}
      id={scene.id}
      className="adegan"
      data-adegan={scene.id}
      data-bar={scene.bar}
      style={{ background: scene.colour }}
    >
      <div className="panggung">
        <h2 className="hanya-suara">{scene.name}</h2>
        <span
          className="nanti-bola"
          data-stasiun=""
          style={
            {
              ...spot(scene.laptop, 1440, 900, 'l'),
              ...spot(scene.phone, 390, 844, 'p'),
              '--bola-warna': scene.ball,
            } as CSSProperties
          }
        />
      </div>
    </section>
  ))
}

/**
 * What the files of a release are. A release of Pairdraw holds over thirty, and a third of them is
 * no app: signatures, checksums and the lists that installed apps ask for updates.
 */
interface Asset {
  name: string
  download_count: number
}

const NO_APP = /\.(sig|json|txt|blockmap|yml|yaml)$|^sha\d+sums/i

/** The first that fits. The archive an installed Mac app updates itself with comes before the rest. */
const KINDS: [RegExp, string][] = [
  [/\.app\.tar\.gz$/i, 'Pembaruan otomatis'],
  [/(aarch64|arm64)\.(dmg|zip)$/i, 'Mac, Apple Silicon'],
  [/(x64|x86_64)\.(dmg|zip)$/i, 'Mac, Intel'],
  [/universal\.(dmg|zip)$|\.dmg$/i, 'Mac'],
  [/\.(exe|msi)$/i, 'Windows'],
  [/\.(deb|rpm|appimage|tar\.gz)$/i, 'Linux'],
]

/** The files people install, without everything around them. */
export const appFiles = <T extends Asset>(assets: T[]) =>
  assets.filter(({ name }) => !NO_APP.test(name))

/** Downloads per kind of file, most first; a file of no known kind keeps its own name. */
export function perKind(assets: Asset[]): { name: string; count: number }[] {
  const kinds = new Map<string, number>()
  for (const { name, download_count } of appFiles(assets)) {
    const kind = KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? name
    kinds.set(kind, (kinds.get(kind) ?? 0) + download_count)
  }
  return [...kinds].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
}

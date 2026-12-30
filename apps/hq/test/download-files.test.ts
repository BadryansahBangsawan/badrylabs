import { expect, test } from 'vitest'
import { appFiles, perKind } from '../src/server/download-files'

const files = Object.entries({
  'latest.json': 143,
  SHA256SUMS: 59,
  'release-manifest.json': 3,
  'App-1.0.0-1.x86_64.rpm': 60,
  'App-1.0.0-1.x86_64.rpm.sig': 2,
  'App_1.0.0_amd64.deb': 90,
  'App_1.0.0_amd64.AppImage': 3,
  'App_1.0.0_amd64.tar.gz': 2,
  'App_1.0.0_aarch64.dmg': 4,
  'App_1.0.0_aarch64.zip': 18,
  'App_1.0.0_x64.dmg': 5,
  'App_1.0.0_x64-setup.exe': 26,
  'App_1.0.0_arm64_en-US.msi': 13,
  'App_aarch64.app.tar.gz': 6,
  'App_aarch64.app.tar.gz.sig': 2,
  'App.flatpak': 1,
}).map(([name, download_count]) => ({ name, download_count }))

test('counts what people install, per system', () => {
  expect(perKind(files)).toEqual([
    { name: 'Linux', count: 155 },
    { name: 'Windows', count: 39 },
    { name: 'Mac, Apple Silicon', count: 22 },
    { name: 'Pembaruan otomatis', count: 6 },
    { name: 'Mac, Intel', count: 5 },
    { name: 'App.flatpak', count: 1 },
  ])
})

test('leaves out signatures, checksums and update lists', () => {
  expect(appFiles(files).reduce((sum, file) => sum + file.download_count, 0)).toBe(228)
})

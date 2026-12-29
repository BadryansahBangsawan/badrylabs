import { expect, test } from 'vitest'
import { samples } from '../src/samples'

// The Android tests parse these, so a changed sample reaches them too. Rewrite with `vitest run -u`.
test('the samples the Android app parses are the current ones', async () => {
  await expect(`${JSON.stringify(samples, null, 2)}\n`).toMatchFileSnapshot(
    '../../../apps/android/app/src/test/resources/contract-samples.json',
  )
})

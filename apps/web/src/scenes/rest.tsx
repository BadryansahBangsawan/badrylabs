import { LembarIkon, type PropAdegan } from './bagian'
import { Berkas } from './berkas'
import './rest.css'
import { Saldo } from './saldo'

/** Scenes 3 to 4 at rest, in order. Markup only: what moves them hooks onto the `data-*` names. */
export function Rest(props: PropAdegan) {
  return (
    <>
      <LembarIkon />
      <Saldo {...props} />
      <Berkas {...props} />
    </>
  )
}

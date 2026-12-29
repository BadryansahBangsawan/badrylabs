import { Awet } from './awet'
import { LembarIkon, type PropAdegan } from './bagian'
import { Berkas } from './berkas'
import { Garis } from './garis'
import { Lain } from './lain'
import { Pairdraw } from './pairdraw'
import './rest.css'
import { Saldo } from './saldo'

/** Scenes 3 to 8 at rest, in order. Markup only: what moves them hooks onto the `data-*` names. */
export function Rest(props: PropAdegan) {
  return (
    <>
      <LembarIkon />
      <Saldo {...props} />
      <Berkas {...props} />
      <Pairdraw {...props} />
      <Awet {...props} />
      <Lain lang={props.lang} />
      <Garis {...props} />
    </>
  )
}

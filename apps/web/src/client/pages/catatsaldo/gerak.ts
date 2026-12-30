/** What the ball does on /catatsaldo: it is a transaction, from the chat field to the pit. */
import type { Buat } from '../../bola/pasang'
import { ketik } from './ketik'
import { lubang } from './lubang'
import { mula } from './mula'
import { sendiri } from './sendiri'

export const adegan: Record<string, Buat> = {
  'catatsaldo-mula': mula,
  'catatsaldo-ketik': ketik,
  'catatsaldo-sendiri': sendiri,
  'catatsaldo-lubang': lubang,
}

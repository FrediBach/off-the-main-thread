import { Transfer, expose } from '@/lib/worker-server'
import { type Address, validateAddress } from './addresses'

const api = {
  ping: (_: null) => true,
  validateOne: (row: Address) => validateAddress(row),
  validateMany(rows: Address[]) {
    const errors = Uint8Array.from(rows, validateAddress)
    return new Transfer(errors, [errors.buffer])
  },
}

export type ValidateApi = typeof api
expose(api)

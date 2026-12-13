// Peak rates for the exercises, not measurements. A sale consumes one ticket
// number. Inventory updates, seat holds and other writes do not.
export const ordersPerSecond = 100
export const orderRate = ordersPerSecond + ' orders/s'
export const orderSlots = [16, 24, 32]

// Rush Hour fences all writes at its gateway, including the orders above.
export const writeTps = 5_000
export const writeRate = writeTps.toLocaleString('en-US') + ' write TPS'
export const writeSlots = [800, 1200]
export const walKiB = 48
export const decodedKiB = 32
export const changeMiBPerSecond = (writeTps * decodedKiB) / 1024

// Only queries reaching sales_dec count in the swap rehearsal. A single
// batched UPDATE may change many rows during the earlier copy phase.
export const leafQueriesPerSecond = 1_000
export const leafRate = leafQueriesPerSecond.toLocaleString('en-US') + ' queries/s'

// Constant arrivals. Reserve a whole place for any partial interval.
export function arrivalsDuringMs(perSecond: number, ms: number) {
  return Math.ceil((perSecond * ms) / 1000)
}

/** Limit independent reads while preserving the order of the input. */
export async function mapConcurrent<T, R>(
  items: readonly T[],
  limit: number,
  read: (item: T) => Promise<R>,
  signal?: AbortSignal,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false
  const worker = async () => {
    while (!failed && next < items.length) {
      signal?.throwIfAborted()
      const index = next++
      try {
        results[index] = await read(items[index])
      } catch (error) {
        failed = true
        throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, worker))
  signal?.throwIfAborted()
  return results
}

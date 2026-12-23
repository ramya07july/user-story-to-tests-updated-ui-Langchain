let active = 0

export async function withConcurrencyLimit<T>(limit: number, task: () => Promise<T>): Promise<T> {
  while (active >= limit) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  active += 1
  try {
    return await task()
  } finally {
    active -= 1
  }
}

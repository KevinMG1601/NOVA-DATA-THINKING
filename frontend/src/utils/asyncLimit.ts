export function createLimiter(max: number) {
  let active = 0;
  const wait: Array<() => void> = [];

  return async function limit<T>(job: () => Promise<T>): Promise<T> {
    if (active >= max) {
      await new Promise<void>((resolve) => {
        wait.push(resolve);
      });
    }
    active += 1;
    try {
      return await job();
    } finally {
      active -= 1;
      wait.shift()?.();
    }
  };
}

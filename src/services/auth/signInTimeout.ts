export async function withSignInTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 15_000,
  message = 'Sign-in method lookup timed out'
): Promise<T> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation(controller.signal),
    new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => {
        controller.abort();
        reject(new Error(message));
      }, timeoutMs);
    }),
  ]).finally(() => clearTimeout(timeout));
}

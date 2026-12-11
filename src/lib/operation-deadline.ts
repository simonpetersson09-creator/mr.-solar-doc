/** Bounds UI waiting and lets callers reject late results before local writes. */
export class OperationTimeoutError extends Error {
  constructor() {
    super("OPERATION_TIMEOUT");
    this.name = "OperationTimeoutError";
  }
}

export function withDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new OperationTimeoutError();
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  return Promise.race([operation(controller.signal), timeout]).finally(() => clearTimeout(timer));
}

export const PURCHASE_PREPARATION_TIMEOUT_MS = 32_000;
export const ADDRESS_RESOLUTION_TIMEOUT_MS = 15_000;
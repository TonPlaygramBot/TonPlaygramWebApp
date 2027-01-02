export function enablePackTransferStart(): void;
export function watchPackTransferStart(signal: AbortSignal, onStart: () => void): boolean;
export function hasPackTransferStart(signal: AbortSignal): boolean;
export function forgetPackTransferStart(signal: AbortSignal): void;
export function notifyPackTransferStart(signal: AbortSignal): void;
export function waitForPackLookup<T>(lookup: Promise<T>, signal: AbortSignal): Promise<T>;

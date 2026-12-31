export function stageOptionalVisualBytes(
  owner: AbortSignal,
  read: (signal: AbortSignal) => Promise<ArrayBuffer>
): {bytes: Promise<ArrayBuffer | undefined>; cancel: () => void};

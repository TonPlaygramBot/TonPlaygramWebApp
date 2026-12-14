export function registerAppBackHandler(handler: () => boolean): () => void;
export function dispatchAppBack(): boolean | undefined;
export function resolveBackFallback(pathname: string): string;
export function handleNativeBack(options: {
  canGoBack: boolean;
  appResult: boolean | undefined;
  notifyListeners: () => boolean;
  history: Pick<History, 'back'>;
  exit: () => void;
}): void;

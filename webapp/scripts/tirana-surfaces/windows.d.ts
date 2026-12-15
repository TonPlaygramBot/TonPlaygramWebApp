interface Window {
  ready?: string[];
  failed?: boolean;
  capture: (name: string, override?: number[]) => Promise<unknown>;
}

export function getNetworkFetch(): typeof fetch | null;
export function installGamePackFetchInterceptor(): boolean;
export function matchGamePackCache(request: Request): Promise<Response | null>;

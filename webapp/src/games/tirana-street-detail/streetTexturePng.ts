/** The local glTF kit embeds PNG data URLs. Let the browser encode the
 * full-size atlas outside the image load handler, retaining the original
 * canvas rasterizer (changing the canvas backend can change edge pixels). */
export async function streetTexturePng(canvas: HTMLCanvasElement): Promise<string> {
  if (!canvas.toBlob || typeof FileReader === 'undefined') return canvas.toDataURL('image/png');
  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(Error('Street texture PNG encoding failed'));
    }, 'image/png');
  });
  return pngDataURL(png);
}

function pngDataURL(png: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? Error('Street texture PNG could not be read'));
    reader.onabort = () => reject(Error('Street texture PNG read cancelled'));
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(Error('Missing street texture PNG'));
    };
    reader.readAsDataURL(png);
  });
}

/** Keep the embedded core glTF format without reading a 2K canvas back from
 * the GPU during city startup. Vite fingerprints the local PNGs. A stale
 * WebView may lack a file after an update, so retain the authored fallback. */
export async function streetMapPng(name: 'bicycle' | `${'color'|'normal'|'orm'}-${1024|2048}`, signal: AbortSignal, fallback: () => Promise<string>) {
  try {
    const url = new URL(`./finish/${name}.png`, import.meta.url);
    const response = await fetch(url, {signal});
    if (!response.ok) throw Error('Missing street map');
    const blob = await response.blob();
    if (blob.type !== 'image/png' || !blob.size) throw Error('Invalid street map');
    return await pngDataURL(blob);
  } catch (error) {
    if (signal.aborted) throw error;
    return fallback();
  }
}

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

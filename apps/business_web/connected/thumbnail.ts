export async function thumbnail(file: File, ratio: number | null = 1) {
  if (
    !['image/jpeg', 'image/png'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error('Choose a JPG or PNG up to 5 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    return thumbnailFromBitmap(bitmap,ratio);
  } finally {
    bitmap.close();
  }
}

export function thumbnailFromBitmap(bitmap:ImageBitmap,ratio:number|null=1){
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Photo preview unavailable.');
  const side = ratio === null ? Math.max(bitmap.width, bitmap.height) : Math.min(bitmap.width / ratio, bitmap.height);
  // This is an output-size limit, not a minimum input size. Preserve even a
  // one-pixel photo instead of upscaling it to a preset thumbnail size.
  const sizes = new Set([480, 340, 240, 160, 120, 80, 48, 24, 12, 1].map(size => Math.max(1, Math.min(size, Math.floor(side)))));
  for (const size of sizes) {
    // Event flyers keep their original composition; their fixed frame is a
    // display concern. Explicit cover and menu ratios retain existing crops.
    canvas.width = ratio === null ? Math.max(1, Math.round(bitmap.width / side * size)) : Math.max(1, Math.round(size * ratio));
    canvas.height = ratio === null ? Math.max(1, Math.round(bitmap.height / side * size)) : size;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (ratio === null) {
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.drawImage(
        bitmap,
        (bitmap.width - side * ratio) / 2,
        (bitmap.height - side) / 2,
        side * ratio,
        side,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    }
    const url = canvas.toDataURL('image/jpeg', 0.8);
    if (url.startsWith('data:image/jpeg;base64,/9j/') && url.length <= 44000) return url;
  }
  throw Error('Photo preview unavailable.');
}

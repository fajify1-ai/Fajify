export async function thumbnail(file: File, ratio = 1) {
  if (
    !['image/jpeg', 'image/png'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error('Choose a JPG or PNG up to 5 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Photo preview unavailable.');
    const side = Math.min(bitmap.width / ratio, bitmap.height);
    for (const size of [480, 340, 240, 160]) {
      canvas.width = size * ratio;
      canvas.height = size;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size * ratio, size);
      ctx.drawImage(
        bitmap,
        (bitmap.width - side * ratio) / 2,
        (bitmap.height - side) / 2,
        side * ratio,
        side,
        0,
        0,
        size * ratio,
        size,
      );
      const url = canvas.toDataURL('image/jpeg', 0.8);
      if (url.length <= 44000) return url;
    }
    throw Error('Choose a smaller image.');
  } finally {
    bitmap.close();
  }
}

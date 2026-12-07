const MAX_FILENAME_LENGTH = 120;

const MIME_EXTENSIONS: Readonly<Record<string, string>> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

export function normalizeVerificationFilename(name: string, mime: string): string {
  const leaf = name.split(/[\\/]/).pop() ?? '';
  const ascii = leaf.normalize('NFKD').replace(/\p{M}/gu, '');
  const cleaned = ascii.replace(/[^A-Za-z0-9 _.()-]/g, '_').trim();
  const match = cleaned.match(/\.[A-Za-z0-9]{1,10}$/);
  const detectedExtension = match?.[0] ?? '';
  const extension = detectedExtension || MIME_EXTENSIONS[mime] || '';
  const stem = (detectedExtension
    ? cleaned.slice(0, cleaned.length - detectedExtension.length)
    : cleaned
  ).replace(/^[. ]+|[. ]+$/g, '');
  const safeStem = /[A-Za-z0-9]/.test(stem) ? stem : 'document';
  const stemLimit = Math.max(1, MAX_FILENAME_LENGTH - extension.length);

  return `${safeStem.slice(0, stemLimit).trimEnd()}${extension}`;
}

export function validVerificationFile(file: File, types: readonly string[]): boolean {
  return types.includes(file.type)
    && file.size >= 8
    && file.size <= 5 * 1024 * 1024;
}

export async function verificationUploadPayload(file: File, documentType?: string) {
  const types = documentType === 'business_photo'
    ? ['image/jpeg', 'image/png']
    : documentType === 'business_video'
      ? ['video/mp4', 'video/webm']
      : ['image/jpeg', 'image/png', 'application/pdf'];

  if (!validVerificationFile(file, types)) {
    throw new Error('Select an accepted file between 8 bytes and 5 MB.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return {
    name: normalizeVerificationFilename(file.name, file.type),
    mime: file.type,
    ...(documentType ? { documentType } : {}),
    base64: btoa(binary),
  };
}

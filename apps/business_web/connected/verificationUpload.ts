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
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));

  return {
    name: normalizeVerificationFilename(file.name, file.type),
    mime: file.type,
    ...(documentType ? { documentType } : {}),
    base64: btoa(binary),
  };
}

// Android gallery URIs can lose read access as soon as the picker closes.
// Keep a private, in-memory copy for this form only, never in the saved draft.
export async function snapshotEvidence(file:File):Promise<File>{
  if(!validVerificationFile(file,Object.keys(MIME_EXTENSIONS)))throw Error('Choose a supported file up to 5 MB.');
  let bytes:ArrayBuffer;
  try{
    bytes=await file.arrayBuffer();
    if(bytes.byteLength!==file.size)throw Error();
  }catch{
    throw Error('Could not read this file. Save it to your device and select it again from Files.');
  }
  const header=new Uint8Array(bytes,0,Math.min(12,bytes.byteLength));
  const matches=(signature:number[],offset=0)=>signature.every((n,i)=>header[i+offset]===n);
  const valid=file.type==='image/jpeg'?matches([255,216,255]):
    file.type==='image/png'?matches([137,80,78,71,13,10,26,10]):
    file.type==='application/pdf'?matches([37,80,68,70,45]):
    file.type==='video/mp4'?header.length===12&&matches([102,116,121,112],4):matches([26,69,223,163]);
  if(!valid)throw Error('This file does not match its format. Choose another file.');
  return new File([bytes],file.name,{type:file.type,lastModified:file.lastModified});
}

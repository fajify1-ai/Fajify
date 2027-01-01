import {validMinor} from './data';
type TicketMetadata={ticketClassName?:string;promoCode?:string;subtotalMinor?:string;discountMinor?:string};
function metadataAmounts(meta:TicketMetadata,total:string){
 if(!validMinor(meta.subtotalMinor)||!validMinor(meta.discountMinor)||!validMinor(total)||BigInt(meta.subtotalMinor)-BigInt(meta.discountMinor)!==BigInt(total))return null;
 return {subtotal:meta.subtotalMinor,discount:meta.discountMinor};
}
type PaymentMode = 'simulated' | 'test' | 'live';

export type ReceiptPdfRecord = TicketMetadata & {
  id: string;
  verified_at: string;
  amount_minor: string;
  currency: string;
  content: string;
  payment_mode?: PaymentMode;
};

const receiptId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// Same artwork as the Customer wordmark. It is kept local, never fetched from
// a third-party image service, so generating a receipt sends no receipt data.
const fajifyMark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42" width="126" height="126" fill="none"><path d="M10 30V15.5C10 8.5 14.7 5 20.2 5c5.2 0 9 3.1 9.3 8.5" stroke="#FA3F38" stroke-width="4.5" stroke-linecap="round"/><path d="M10 18.5h10.5M10 25h21v4.2c0 5.1-3.3 7.8-7.6 7.8-3 0-4.9-1.6-5.4-4" stroke="#FA3F38" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="36" r="2.6" fill="#FA3F38"/></svg>';

export function receiptPdfDetails(receipt: ReceiptPdfRecord) {
  if (!receiptId.test(receipt.id) || !/^[0-9]{1,23}$/.test(receipt.amount_minor) ||
      !/^[A-Z]{3}$/.test(receipt.currency)) {
    throw new Error('Invalid payment receipt');
  }
  const instant = new Date(receipt.verified_at);
  if (!Number.isFinite(instant.getTime())) throw new Error('Invalid payment receipt timestamp');
  const fractionDigits = new Intl.NumberFormat('en-GB', {
    style: 'currency', currency: receipt.currency,
  }).resolvedOptions().maximumFractionDigits ?? 2;
  const raw = receipt.amount_minor.padStart(fractionDigits + 1, '0');
  const split = raw.length - fractionDigits;
  const whole = raw.slice(0, split).replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const displayedAmount = receipt.currency + ' ' + whole + (fractionDigits ? '.' + raw.slice(split) : '');
  const legacyMode = /(?:^|\r?\n)Simulated at:/.test(receipt.content) ? 'simulated'
    : /(?:^|\r?\n)Test(?:ed)? at:/.test(receipt.content) ? 'test' : undefined;
  const mode = receipt.payment_mode ?? legacyMode;
  return {
    filename: `fajify-receipt-${receipt.id}.pdf`,
    displayedAmount,
    paidOn: new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos',
    }).format(instant) + ' (Lagos)',
    status: mode === 'simulated' ? 'Simulated payment' : mode === 'test' ? 'Test payment' : 'Verified payment',
    isTest: mode === 'test' || mode === 'simulated',
  };
}

export async function buildReceiptPdf(
  receipt: ReceiptPdfRecord, qrPng: Uint8Array | string, logoPng: Uint8Array | string,
) {
  const details = receiptPdfDetails(receipt);
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Fajify payment receipt');
  doc.setAuthor('Fajify');
  doc.setSubject('Payment receipt');
  const pricing=metadataAmounts(receipt,receipt.amount_minor);
  const extra=!!receipt.ticketClassName||!!receipt.promoCode||!!pricing&&BigInt(pricing.discount)>BigInt(0);
  const shift=extra?84:0;
  const page = doc.addPage([440, 610+shift]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [qr, logo] = await Promise.all([doc.embedPng(qrPng), doc.embedPng(logoPng)]);

  const ink = rgb(.106, .094, .111);
  const muted = rgb(.36, .32, .37);
  const red = rgb(.74, .15, .14);
  const line = rgb(.91, .88, .90);
  const pale = rgb(.978, .967, .971);
  const warn = rgb(.999, .940, .926);
  const box = (x: number, y: number, width: number, height: number, color = pale) =>
    page.drawRectangle({ x, y, width, height, color });
  const text = (value: string, x: number, y: number, size: number, strong = false, color = ink) => {
    const font = strong ? bold : regular;
    const fit = Math.min(size, size * (404 - x) / font.widthOfTextAtSize(value, size));
    page.drawText(value, { x, y, size: fit, color, font });
  };
  const divider = (y: number) => page.drawLine({
    start: { x: 34, y }, end: { x: 406, y }, thickness: .7, color: line,
  });
  box(0, 605+shift, 440, 5, rgb(.98, .247, .22));
  page.drawImage(logo, { x: 33, y: 542+shift, width: 38, height: 38 });
  text('fajify', 77, 552+shift, 25, true);
  text('PAYMENT RECORD', 297, 559+shift, 9, true, muted);

  text('Payment receipt', 34, 502+shift, 25, true);
  text('A copy of the payment recorded in your Fajify account.', 34, 481+shift, 10, false, muted);

  box(34, 373+shift, 372, 88);
  text(details.isTest ? 'SIMULATED / TEST AMOUNT' : 'RECORDED AMOUNT', 50, 437+shift, 9, true, muted);
  text(details.displayedAmount, 50, 408+shift, 25, true);
  text(details.status, 50, 388+shift, 11, true, details.isTest ? red : ink);

  if (details.isTest) {
    box(34, 335+shift, 372, 29, warn);
    text('TEST RECEIPT  /  No real charge was made', 48, 346+shift, 11, true, red);
  }
  text('Recorded on', 34, 310+shift, 9, true, muted);
  text(details.paidOn, 34, 293+shift, 12, true);
  text('Payment reference', 34, 267+shift, 9, true, muted);
  text(receipt.id, 34, 250+shift, 12);
  if(extra){
    let y=303;
    // Standard Helvetica cannot encode every Unicode merchant name. Render exact
    // supported names, otherwise explicitly direct the reader to the full receipt.
    const safe=(value:string)=>{try{regular.encodeText(value);return value;}catch{return 'See online receipt';}};
    if(receipt.ticketClassName){text('Ticket class: '+safe(receipt.ticketClassName),34,y,10,true);y-=17;}
    if(receipt.promoCode){text('Promo code: '+safe(receipt.promoCode),34,y,10,true);y-=17;}
    if(pricing&&BigInt(pricing.discount)>BigInt(0)){
      text('Subtotal: '+receiptPdfDetails({...receipt,amount_minor:pricing.subtotal}).displayedAmount,34,y,10);y-=17;
      text('Discount: -'+receiptPdfDetails({...receipt,amount_minor:pricing.discount}).displayedAmount,34,y,10);
    }
  }
  divider(230);

  page.drawRectangle({ x: 34, y: 87, width: 126, height: 126, borderColor: line, borderWidth: .8 });
  page.drawImage(qr, { x: 38, y: 91, width: 118, height: 118 });
  text('Scan to open this receipt', 176, 178, 14, true);
  text('Sign in to the customer account that', 176, 155, 10, false, muted);
  text('owns this payment to see the original.', 176, 139, 10, false, muted);
  text('This is not a pickup or admission code.', 176, 116, 9, false, muted);

  divider(65);
  text('FAJIFY  /  TICKET PAYMENTS', 34, 45, 9, true, muted);
  text('01 / 01', 368, 45, 9, true, muted);
  return doc.save();
}

async function pngFromSvg(markup: string, size: number) {
  const image = new Image();
  const pixels = await new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not render receipt artwork'));
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
  });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare receipt artwork');
  context.drawImage(pixels, 0, 0, size, size);
  return canvas.toDataURL('image/png');
}

export async function downloadReceiptPdf(receipt: ReceiptPdfRecord, qrSvg: SVGSVGElement) {
  const { filename } = receiptPdfDetails(receipt);
  const svg = qrSvg.cloneNode(true) as SVGSVGElement;
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('width', '480');
  svg.setAttribute('height', '480');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const [qr, logo] = await Promise.all([
    pngFromSvg(new XMLSerializer().serializeToString(svg), 480),
    pngFromSvg(fajifyMark, 126),
  ]);
  const bytes = await buildReceiptPdf(receipt, qr, logo);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Leave the URL available while Safari hands off the download.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReceiptPdf, receiptPdfDetails } from '../connected/receiptPdf';

const fixture = {
  id: 'a13e4c80-1244-4160-a878-f868d4fb01d2',
  verified_at: '2026-12-21T16:16:00.000Z',
  amount_minor: '1500000',
  currency: 'NGN',
  content: 'FAJIFY PAYMENT RECEIPT\nSimulated at: 2026-12-21T16:16:00.000Z',
};
const pixel = new Uint8Array(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=', 'base64',
));

test('receipt PDF keeps minor units exact and Lagos time, warns for both test payment modes', () => {
  const simulated = receiptPdfDetails(fixture);
  assert.equal(simulated.displayedAmount, 'NGN 15,000.00');
  assert.match(simulated.paidOn, /17:16.*Lagos/);
  assert.equal(simulated.filename, 'fajify-receipt-' + fixture.id + '.pdf');
  assert.deepEqual([simulated.status,simulated.isTest], ['Simulated payment',true]);
  const testReceipt = receiptPdfDetails({ ...fixture, content:'Verified receipt',payment_mode:'test' });
  assert.deepEqual([testReceipt.status,testReceipt.isTest], ['Test payment',true]);
  const verified = receiptPdfDetails({ ...fixture, content:'Verified receipt',payment_mode:'live' });
  assert.deepEqual([verified.status,verified.isTest], ['Verified payment',false]);
  assert.equal(receiptPdfDetails({ ...fixture, amount_minor:'900719925474099199' }).displayedAmount,
    'NGN 9,007,199,254,740,991.99');
  assert.throws(() => receiptPdfDetails({ ...fixture, id: '../private' }), /Invalid payment receipt/);
  assert.throws(() => receiptPdfDetails({ ...fixture, amount_minor:'NaN' }), /Invalid payment receipt/);
});

test('receipt PDF is generated as a single branded document using supplied local artwork', async () => {
  const bytes = await buildReceiptPdf({ ...fixture,payment_mode:'simulated' },pixel,pixel);
  assert.ok(Buffer.from(bytes).subarray(0,5).equals(Buffer.from('%PDF-')));
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getTitle(),'Fajify payment receipt');
  assert.equal(doc.getAuthor(),'Fajify');
  assert.equal(doc.getPageCount(),1);
});


test('tiered discounted receipt keeps exact final total and supports arbitrary class names',async()=>{
 const discounted={...fixture,amount_minor:'900000',subtotalMinor:'1000000',discountMinor:'100000',ticketClassName:'VIP – Ìbàdàn 🎟️',promoCode:'VIP10'};
 assert.equal(receiptPdfDetails(discounted).displayedAmount,'NGN 9,000.00');
 const bytes=await buildReceiptPdf(discounted,pixel,pixel);
 const {PDFDocument}=await import('pdf-lib');
 assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
});

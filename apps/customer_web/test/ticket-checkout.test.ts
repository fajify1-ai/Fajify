import assert from 'node:assert/strict';
import test from 'node:test';
import {validTicketClasses,validTicketQuote,metadataAmounts,validPromoCode} from '../connected/ticketCheckout';
test('ticket quote uses authoritative exact amount and rejects zero, negative or inconsistent discounts',()=>{
 const quote={amountMinor:'90000',subtotalMinor:'100000',discountMinor:'10000',currency:'NGN'};
 assert.equal(validTicketQuote(quote),true);
 assert.equal(validTicketQuote({...quote,amountMinor:'90001'}),false);
 assert.equal(validTicketQuote({...quote,amountMinor:'0',discountMinor:'100000'}),false);
 assert.equal(validTicketQuote({...quote,discountMinor:'-1'}),false);
 assert.deepEqual(metadataAmounts(quote,quote.amountMinor),{subtotal:'100000',discount:'10000'});
 assert.equal(metadataAmounts(quote,'90001'),null);
 assert.equal(validPromoCode(' early20 '),'EARLY20');
 assert.equal(validPromoCode('wrong code'),null);
});
test('ticket inventory distinguishes legacy from zero-active-tier events',()=>{
 const row={id:'1',name:'VIP',priceMinor:'150000',capacity:20,held:1,issued:9,remaining:10,active:true};
 assert.equal(validTicketClasses({items:[],legacy:true}),true);
 assert.equal(validTicketClasses({items:[],legacy:false}),true);
 assert.equal(validTicketClasses({items:[row],legacy:false}),true);
 assert.equal(validTicketClasses({items:[row],legacy:true}),false);
 assert.equal(validTicketClasses({items:[{...row,remaining:11}],legacy:false}),false);
});

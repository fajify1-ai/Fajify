import assert from 'node:assert/strict';
import test from 'node:test';
import {classInput,promoInput,validTicketClassList,validPromoList} from '../connected/ticketManagement';
test('class editor encodes NGN minor units exactly without inventing stock',()=>{
 assert.deepEqual(classInput(' VIP ','5000.25',20),{name:'VIP',priceMinor:'500025',capacity:20});
 for(const price of ['-1','1e3','0','1.123','90071992547410000'])assert.equal(classInput('VIP',price,20),null);
 assert.equal(classInput('', '1000',20),null);assert.equal(classInput('Regular','1000',0),null);
});
test('promo editor uses Lagos midnight and rejects invalid percentages and date limits',()=>{
 const date='2099-01-15';
 assert.deepEqual(promoInput(' vip10 ','10%',date,50,1,['event']),{code:'VIP10',discountKind:'percent',discountValue:'10',expiresAt:'2099-01-15T22:59:59.999Z',usageLimit:50,perPersonLimit:1,eventIds:['event']});
 assert.equal(promoInput('VIPSAVE','₦1,000.50',date,10,2,[])?.discountValue,'100050');
 for(const off of ['0%','100%','-100','free'])assert.equal(promoInput('VIP10',off,date,10,1,[]),null);
 assert.equal(promoInput('VIP10','5%','2099-02-30',10,11,[]),null);
 assert.equal(promoInput('VIP10','5%','2099-02-30',10,1,[]),null);
 assert.equal(promoInput('VIP10','5%','2000-01-01',10,1,[]),null);
});


test('merchant list contracts fail closed on malformed responses',()=>{
 const row={id:'1',name:'VIP',priceMinor:'150000',capacity:20,held:1,issued:9,remaining:10,active:true};
 assert.equal(validTicketClassList({items:[row]}),true);
 assert.equal(validTicketClassList({inventory:row}),false);
 assert.equal(validTicketClassList({items:[{...row,remaining:11}]}),false);
 const promo={id:'1',code:'VIP10',discountKind:'percent',discountValue:'10',expiresAt:'2099-01-01T10:00:00Z',usageLimit:10,perPersonLimit:1,used:4,held:1,eventIds:[],active:true};
 assert.equal(validPromoList({items:[promo]}),true);
 assert.equal(validPromoList({items:[{...promo,held:7}]}),false);
});

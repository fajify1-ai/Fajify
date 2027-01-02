import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAdmissionPage} from '../connected/eventAdmissionModel';
const row=(n:number)=>({key:'admission-'+n,name:'Attendee '+n,ticketClassName:n%2?'Regular':null,status:n===1?'redeemed':'issued'});
test('accepts a genuine zero and summary-only event admissions count',()=>{
 const empty={total:0,checkedIn:0,items:[],nextOffset:null};
 const summary={total:620,checkedIn:12,items:[],nextOffset:null};
 assert.deepEqual(readAdmissionPage(empty,0,0),empty);
 assert.deepEqual(readAdmissionPage(summary,0,0),summary);
 assert.equal(readAdmissionPage({...summary,checkedIn:621},0,0),null);
 assert.equal(readAdmissionPage({...summary,items:[row(1)]},0,0),null);
 assert.equal(readAdmissionPage({...summary,nextOffset:0},0,0),null);
});
test('accepts bounded pages and rejects incomplete, overlong or contradictory rows',()=>{
 const page={total:27,checkedIn:1,items:Array.from({length:25},(_,i)=>row(i+1)),nextOffset:25};
 assert.deepEqual(readAdmissionPage(page,25,0),page);
 const last={total:27,checkedIn:1,items:[row(26),row(27)],nextOffset:null};
 assert.deepEqual(readAdmissionPage(last,25,25),last);
 assert.equal(readAdmissionPage({...page,nextOffset:26},25,0),null);
 assert.equal(readAdmissionPage({...page,nextOffset:null},25,0),null);
 assert.equal(readAdmissionPage({...page,items:[...page.items,row(26)]},25,0),null);
 assert.equal(readAdmissionPage({...page,items:[...page.items.slice(1),page.items[1]]},25,0),null);
 assert.equal(readAdmissionPage({...last,items:[{...row(26),status:'cancelled'},row(27)]},25,25),null);
 assert.equal(readAdmissionPage({...last,items:[{...row(26),name:'  '},row(27)]},25,25),null);
});

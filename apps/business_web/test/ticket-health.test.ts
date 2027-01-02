import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticketReviewMetric} from '../connected/TicketBusinessHealth';
const base={branches:1,catalogue_items:1,reservations:0,orders:0,fulfilled_order_total_minor:'0'};
test('Health uses real business review count and rating; no optimistic badge without rating evidence',()=>{
 assert.deepEqual(ticketReviewMetric({...base,customer_rating:4.7,review_count:52}),{count:52,rating:4.7,tone:'good'});
 assert.deepEqual(ticketReviewMetric({...base,customer_rating:3.5,review_count:2}),{count:2,rating:3.5,tone:'watch'});
 assert.deepEqual(ticketReviewMetric({...base,customer_rating:4.7,review_count:0}),{count:0,rating:null,tone:undefined});
 assert.deepEqual(ticketReviewMetric({...base,customer_rating:6,review_count:52}),{count:52,rating:null,tone:undefined});
 assert.deepEqual(ticketReviewMetric(base),{count:null,rating:null,tone:undefined});
});

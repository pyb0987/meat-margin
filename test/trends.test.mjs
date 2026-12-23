import test from 'node:test';
import assert from 'node:assert/strict';
import {trendPages} from '../dist/trends.mjs';
const event=(at,price=2500,productId='p')=>({at,productId,after:{id:productId,name:'test',cost:18000,price,loss:10,quantity:0}});
test('Monday in Seoul starts a new week and prices use 100 g',()=>{
 const [week]=trendPages([event('2026-01-04T14:59:59Z'),event('2026-01-04T15:00:00Z',3000)],'p');
 assert.equal(week[4].label,'12/29');
 assert.equal(week[5].label,'1/5');
 assert.equal(week[4].margin,20);
 assert.equal(week[4].cost,1800);
 assert.equal(week[5].price,3000);
 assert.equal(week[5].loss,10);
});
test('monthly close uses last saved snapshot per product with gaps and year rollover',()=>{
 const history=[event('2025-12-31T15:00:00Z',3000),event('2025-12-31T14:59:59Z'),event('2026-01-05T15:00:00Z',2000,'q'),event('2026-01-04T10:00:00Z',2900),event('2025-10-01T00:00:00Z')];
 const [month]=trendPages(history,'p',true);
 assert.equal(month[5].price,2900);
 assert.equal(month[4].price,2500);
 assert.equal(month[3].price,undefined);
 assert.equal(month[2].date,'2025년 10월');
 assert.deepEqual(trendPages(history,'unknown'),[]);
});
test('older windows skip empty spans, retain negative margins and break timestamp ties newest first',()=>{
 const pages=trendPages([event('2026-02-10',1500),event('2026-02-10'),event('2024-01-01')],'p');
 assert.equal(pages.length,2);
 assert.ok(pages[0][5].margin<0);
 assert.equal(pages[1][5].label,'1/1');
});

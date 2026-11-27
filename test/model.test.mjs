import test from 'node:test';import assert from 'node:assert/strict';
import {calculate,priceForMargin,totals,emptyState,saveProduct,validateBackup,activeProducts,setProductDeleted} from '../dist/model.mjs';
const p={id:'test',name:'Synthetic pork',cost:19000,loss:10,price:3000,quantity:100};
test('100kg purchased becomes 90kg saleable; loss applied once',()=>{const c=calculate(p);assert.equal(c.purchase,1900000);assert.equal(c.saleable,90);assert.equal(c.revenue,2700000);assert.equal(c.profit,800000);assert.ok(Math.abs(c.margin-29.6296296296)<1e-8);});
test('quantity changes profit but not margin; zero quantity is allowed',()=>{assert.equal(calculate({...p,quantity:0}).profit,0);assert.equal(calculate({...p,quantity:1}).margin,calculate(p).margin);});
test('target margin uses revenue denominator',()=>{assert.equal(priceForMargin({...p,cost:8000,loss:20},50),2000);});
test('aggregate margin weighted by revenue, not product count',()=>{const t=totals([{...p,cost:5000,loss:0,price:1000,quantity:1},{...p,cost:9000,loss:0,price:1000,quantity:9}]);assert.equal(t.revenue,100000);assert.equal(t.profit,14000);assert.ok(Math.abs(t.margin-14)<1e-10);});
test('invalid inputs rejected; negative profit remains visible',()=>{for(const patch of [{loss:100},{loss:-1},{quantity:-1},{cost:NaN},{price:0}])assert.throws(()=>calculate({...p,...patch}));assert.ok(calculate({...p,price:1000}).profit<0);});
test('saved history immutable and no-op save adds no record',()=>{const first=saveProduct(emptyState(),p,'2026-11-25T12:00:00Z');const next=saveProduct(first,{...p,cost:20000},'2026-11-26T12:00:00Z');assert.equal(first.products[0].cost,19000);assert.equal(next.history[0].before.cost,19000);assert.equal(next.history[1].after.cost,19000);assert.equal(saveProduct(next,{...p,cost:20000}),next);assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(next))),next);});
test('invalid backup cannot be imported',()=>{assert.throws(()=>validateBackup({version:2}));const s=saveProduct(emptyState(),p);assert.throws(()=>validateBackup({...s,products:[...s.products,...s.products]}));assert.throws(()=>validateBackup({...s,history:[]}));assert.throws(()=>validateBackup({...s,products:[{...s.products[0],price:1}]}));});

test('delete and restore preserve exact products/history through backup round trip',()=>{
 const original=saveProduct(emptyState(),p,'2026-11-27T00:00:00Z');
 const deleted=setProductDeleted(original,p.id,true);
 assert.equal(activeProducts(deleted).length,0);assert.equal(totals(activeProducts(deleted)).profit,0);
 assert.deepEqual(deleted.products,original.products);assert.deepEqual(deleted.history,original.history);
 assert.throws(()=>saveProduct(deleted,{...p,price:4000}));
 const roundTrip=validateBackup(JSON.parse(JSON.stringify(deleted)));
 const restored=setProductDeleted(roundTrip,p.id,false);
 assert.equal(activeProducts(restored).length,1);assert.equal(totals(activeProducts(restored)).profit,800000);
 assert.deepEqual(restored.history,original.history);assert.equal(restored.revision,original.revision+2);
 assert.equal(setProductDeleted(restored,p.id,false),restored);
 assert.equal(validateBackup(original),original,'legacy backups remain supported');
 for(const ids of [['missing'],[p.id,p.id],null,[42]])assert.throws(()=>validateBackup({...original,deletedProductIds:ids}));
});

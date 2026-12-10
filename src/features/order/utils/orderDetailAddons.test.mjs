import test from 'node:test';
import assert from 'node:assert/strict';
import {groupOrderDetailAddons} from './orderDetailAddons.js';
test('groups exact repeated add-on entries while retaining their count and distinct prices or quantities',()=>{
 const a={name:'Bread',quantity:2,unitPrice:'10',totalPrice:'20'};
 const grouped=groupOrderDetailAddons([a,{...a},{...a,quantity:1,totalPrice:'10'},'Sauce']);
 assert.equal(grouped.length,3);assert.equal(grouped[0].entries,2);assert.equal(grouped[0].quantity,2);assert.equal(grouped[0].totalPrice,'20');assert.equal(grouped[1].quantity,1);assert.equal(grouped[2].name,'Sauce');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryOptions, menuOptions, menuSlug, rowsFrom, findCategory, findMenu, upsertOption } from '../src/pages/foodDropdownOptions.mjs';
test('saved categories are included even without food items; case-insensitive master precedence',()=>{
 const options=categoryOptions([{id:1,name:'Dinner'},{id:2,name:'Salads'}],['dinner','Lunch'],['Dinner','Breakfast']);
 assert.deepEqual(options.map(o=>o.value),['Dinner','Salads','Lunch','Breakfast']);
 assert.equal(options[1].group,'Saved categories');
});
test('exact legacy selection is preserved when editing',()=>{
 assert.ok(categoryOptions([{name:'Dinner'}],[],[],'dinner').some(o=>o.value==='dinner'));
 assert.ok(menuOptions([],[], 'Legacy').some(o=>o.value==='Legacy'));
});
test('special menus use server slug and display human name; built-ins remain available',()=>{
 const options=menuOptions([{slug:'protein-pack',name:'Protein Pack'},{slug:'diet',name:'Diet Meals'}],['legacy']);
 assert.deepEqual(options.find(o=>o.value==='protein-pack'),{value:'protein-pack',label:'Protein Pack',group:'Saved special menus'});
 assert.equal(options.filter(o=>o.value==='diet').length,1);
 assert.ok(options.some(o=>o.value==='all'));
 assert.ok(options.some(o=>o.value==='legacy'));
});
test('slug and duplicate matching align with admin special menu API',()=>{
 assert.equal(menuSlug('  Protein & Power Meals  '),'protein-power-meals');
 assert.equal(menuSlug('----'),'');
 assert.equal(findMenu([{slug:'protein-pack',name:'Protein Pack'}],'Protein Pack','protein-pack').slug,'protein-pack');
 assert.equal(findCategory([{name:'Dinner'}],'dinner').name,'Dinner');
});
test('list extraction and in-memory record reconciliation',()=>{
 assert.deepEqual(rowsFrom({data:{data:{data:[1]}}}),[1]);
 assert.throws(()=>rowsFrom({data:{data:null}}));
 assert.deepEqual(upsertOption([{name:'Dinner'}],{name:'dinner',id:2},'name'),[{name:'dinner',id:2}]);
});

import {get} from './api.js';

// Verify all items before modifying the displayed cart; the server still
// checks expected_unit_price atomically when creating the order.
export async function refreshFoodOfferCart(cart) {
  const list = await get('/food-items');
  const byId = new Map(list.map(m=>[Number(m.id),m]));
  const updated = cart.items.map(line=>{
    const item=byId.get(Number(line.id));
    if (!item) throw Error(line.name+' is unavailable. Remove it from your cart.');
    const price=Number(item.price);
    if (!Number.isFinite(price)||price<0) throw Error('Unable to verify current food prices.');
    return {...line,price};
  });
  if (updated.some((line,i)=>Math.round(line.price*100)!==Math.round(cart.items[i].price*100))) {
    cart.replacePrices(updated);
    return true;
  }
  return false;
}

import {useEffect, useState} from 'react';
import './HomePromotions.css';

async function request(path, options={}) {
  const token = sessionStorage.getItem('admin_token');
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
  const response = await fetch(base+path, {
    ...options,
    headers:{Accept:'application/json','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  });
  let json;
  try { json = await response.json(); } catch { throw Error('Unable to connect to the API.'); }
  if (!response.ok || !json.success) throw Error(response.status === 401 || response.status === 403 ? 'Please sign in as an admin.' : response.status === 422 ? (Object.values(json.errors || {}).flat()[0] || 'Please check your settings.') : 'Unable to save or load the settings.');
  return json.data;
}
export default function HomePromotions() {
  const [form,setForm]=useState(null), [meals,setMeals]=useState([]), [busy,setBusy]=useState(false), [error,setError]=useState(''), [saved,setSaved]=useState(''), [search,setSearch]=useState('');
  async function load(signal) {
    setBusy(true);setError('');setSaved('');
    try {
      const [settings,food]=await Promise.all([request('/admin/home-promotions',{signal}),request('/food-items',{signal})]);
      if(signal?.aborted)return;
      setForm(settings);setMeals(food);
    } catch(e){if(!signal?.aborted)setError(e.message);}
    finally{if(!signal?.aborted)setBusy(false);}
  }
  useEffect(()=>{const controller=new AbortController();load(controller.signal);return()=>controller.abort();},[]);
  function change(key,value){setForm(prev=>({...prev,[key]:value}));setSaved('');}
  async function save(e) {
    e.preventDefault();setBusy(true);setError('');setSaved('');
    try {setForm(await request('/admin/home-promotions',{method:'PUT',body:JSON.stringify(form)}));setSaved('Saved. The customer website and app will show the updated settings after refresh.');}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const offers=form?.food_offers || [];
  const regular=m=>Number(m.original_price ?? m.price);
  function setOffer(id,value){change('food_offers',offers.map(o=>o.food_item_id===id?{...o,offer_price:value}:o));}
  function removeOffer(id){change('food_offers',offers.filter(o=>o.food_item_id!==id));}
  const selected=form?.featured_food_ids || [];
  const missing=selected.filter(id=>!meals.some(m=>Number(m.id)===id));
  return <div className="hp-admin"><div className="hp-heading"><div><h1>Home Promotions</h1><p>Manage special offers and popular meals on the customer app and website.</p></div><button type="button" onClick={()=>load()} disabled={busy}>Refresh</button></div>
    {error && <p role="alert" className="hp-error">{error}</p>}
    {saved && <p role="status" className="hp-success">{saved}</p>}
    {!form ? <p>{busy?'Loading promotions…':'Settings unavailable. Click Refresh.'}</p> : <form onSubmit={save}>
      <fieldset disabled={busy} className="hp-card">
        <legend>Special Offers</legend>
        <label className="hp-check"><input type="checkbox" checked={form.offer_enabled} onChange={e=>change('offer_enabled',e.target.checked)}/> Enable food item offers</label>
        <p>Choose up to eight food items and set their discounted selling prices. The discount applies to ordinary food orders, not subscriptions.</p>
        <label>Add food item to offers<select value="" disabled={offers.length>=8} onChange={e=>{const id=Number(e.target.value);if(id)change('food_offers',[...offers,{food_item_id:id,offer_price:''}]);}}>
          <option value="">Select food item…</option>
          {meals.filter(m=>regular(m)>0.01&&!offers.some(o=>o.food_item_id===Number(m.id))).map(m=><option key={m.id} value={m.id}>{m.name} · ₹{regular(m).toFixed(2)}</option>)}
        </select></label>
        {offers.map(o=>{const meal=meals.find(m=>Number(m.id)===o.food_item_id);return <div className="hp-offer-row" key={o.food_item_id}>
          <div><strong>{meal?.name||'Unavailable item #'+o.food_item_id}</strong>{meal&&<small>Regular price: ₹{regular(meal).toFixed(2)}</small>}</div>
          <label>Offer price (₹)<input required type="number" step="0.01" min="0.01" max={meal?Math.max(0,(regular(meal)-0.01)).toFixed(2):undefined} value={o.offer_price} onChange={e=>setOffer(o.food_item_id,e.target.value)} disabled={!meal}/></label>
          <button type="button" onClick={()=>removeOffer(o.food_item_id)}>Remove</button>
        </div>;})}
        {offers.length===0&&<p>No food offers configured. Add an item above.</p>}
        <small>Regular catalogue prices remain unchanged in Food Items. Customers see and pay the active offer price automatically. Disable offers to restore the original prices.</small>
      </fieldset>
      <fieldset disabled={busy} className="hp-card">
        <legend>Popular This Week</legend>
        <label className="hp-check"><input type="checkbox" checked={form.popular_enabled} onChange={e=>change('popular_enabled',e.target.checked)}/> Display popular meals</label>
        <p>Leave the selection empty for automatic ranking by orders over the last 7 days, or choose up to eight available meals to feature instead.</p>
        <div className="hp-selection"><strong>{selected.length}/8 selected</strong><button type="button" onClick={()=>change('featured_food_ids',[])} disabled={!selected.length}>Use automatic ranking</button></div>
        <label>Find meal<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or category"/></label>
        <div className="hp-meals">
          {missing.map(id=><label className="hp-check" key={id}><input type="checkbox" checked onChange={()=>change('featured_food_ids',selected.filter(x=>x!==id))}/> Unavailable item #{id} — remove</label>)}
          {meals.filter(m=>[m.name,m.category].join(' ').toLowerCase().includes(search.toLowerCase())).map(m=>{const id=Number(m.id),checked=selected.includes(id);return <label className="hp-check" key={id}><input type="checkbox" checked={checked} disabled={!checked&&selected.length>=8} onChange={e=>change('featured_food_ids',e.target.checked?[...selected,id]:selected.filter(x=>x!==id))}/><span>{m.name}<small> {m.category} · ₹{regular(m).toFixed(2)}</small></span></label>;})}
        </div>
      </fieldset>
      <button className="hp-save" type="submit" disabled={busy}>{busy?'Please wait…':'Save Promotions'}</button>
    </form>}
  </div>;
}

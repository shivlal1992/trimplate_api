import React, {useEffect, useMemo, useRef, useState} from 'react';
import api from '../api/api';
import {CheckCircle2, CircleOff, RefreshCw, Save, Tag, Trash2} from 'lucide-react';
import './HomePromotions.css';

const money = value => Number(value).toLocaleString('en-IN', {style:'currency',currency:'INR'});
const validId = id => Number.isSafeInteger(Number(id)) && Number(id) > 0;
const cents = value => Math.round(Number(value)*100);
const payloadFor = form => ({
  offer_enabled: form.offer_enabled,
  food_offers: form.food_offers.map(o => ({
    food_item_id: o.food_item_id,
    offer_price: String(o.offer_price),
    is_active: o.is_active
  })),
  popular_enabled: form.popular_enabled,
  featured_food_ids: form.featured_food_ids,
  expected_revision: form.revision
});
const signature = form => JSON.stringify(payloadFor(form));

function parseSettings(response) {
  const data = response?.data?.data;
  if (response?.data?.success !== true || !data ||
      typeof data.offer_enabled !== 'boolean' || typeof data.popular_enabled !== 'boolean' ||
      !Array.isArray(data.food_offers) || !Array.isArray(data.featured_food_ids) ||
      !Array.isArray(data.catalogue) || typeof data.revision !== 'string' ||
      data.revision.length !== 64) {
    throw Error('The offers API returned incomplete settings. Deploy the updated backend and refresh before saving.');
  }
  const offers = data.food_offers.map(o => {
    if (!validId(o.food_item_id) || !Number.isFinite(Number(o.offer_price)) ||
        cents(o.offer_price) <= 0 || typeof o.is_active !== 'boolean') {
      throw Error('One or more saved offers could not be read. No settings have been changed.');
    }
    return {food_item_id:Number(o.food_item_id), offer_price:String(o.offer_price), is_active:o.is_active};
  });
  if (offers.length > 8 || new Set(offers.map(o=>o.food_item_id)).size !== offers.length) {
    throw Error('Saved offers contain invalid or duplicate items. No settings have been changed.');
  }
  const catalogue = data.catalogue.map(m => {
    if (!validId(m.id) || typeof m.name !== 'string' || !Number.isFinite(Number(m.price))) {
      throw Error('The food catalogue could not be read. No settings have been changed.');
    }
    return {...m, id:Number(m.id), is_available:m.is_available === true};
  });
  return {
    form:{offer_enabled:data.offer_enabled, food_offers:offers, popular_enabled:data.popular_enabled,
      featured_food_ids:data.featured_food_ids.map(Number), revision:data.revision},
    catalogue
  };
}

function explain(error) {
  const status = error?.response?.status;
  const body = error?.response?.data;
  if (status===401 || status===403) return 'Please sign in again as an administrator.';
  if (status===409) return 'Promotions changed in another session. Refresh before saving.';
  if (status===422) return Object.values(body?.errors || {}).flat()[0] || 'Please check the offer prices and selected items.';
  if (error?.response) return 'The promotion settings could not be loaded or saved. Please try again.';
  return error?.message || 'Unable to connect. Please try again.';
}

export default function HomePromotions() {
  const [form,setForm] = useState(null), [meals,setMeals] = useState([]);
  const [savedSignature,setSavedSignature] = useState('');
  const [busy,setBusy] = useState(true), [error,setError] = useState(''), [saved,setSaved] = useState('');
  const [search,setSearch] = useState('');
  const lock = useRef(false);
  const byId = useMemo(() => new Map(meals.map(m=>[m.id,m])), [meals]);
  const dirty = !!form && signature(form)!==savedSignature;

  function accept(result) {
    const next = parseSettings(result);
    setForm(next.form);
    setMeals(next.catalogue);
    setSavedSignature(signature(next.form));
  }

  async function load(signal) {
    if (lock.current && !signal) return;
    lock.current = true;
    setBusy(true); setError(''); setSaved('');
    try {
      const response = await api.get('/admin/home-promotions', {signal,params:{_ts:Date.now()}});
      if (!signal?.aborted) accept(response);
    } catch(e) {
      if (!signal?.aborted) {
        setError(explain(e));
        setForm(null); // Never let an incomplete response look like an empty list.
      }
    } finally {
      if (!signal?.aborted) { setBusy(false); lock.current=false; }
    }
  }

  useEffect(()=>{
    const controller = new AbortController();
    load(controller.signal);
    return ()=>controller.abort();
  },[]);

  function change(key,value) {
    setForm(prev=>({...prev,[key]:value}));
    setSaved('');
  }
  function updateOffer(id,values) {
    setForm(prev=>({...prev, food_offers:prev.food_offers.map(o=>o.food_item_id===id?{...o,...values}:o)}));
    setSaved('');
  }
  function removeOffer(id) {
    setForm(prev=>({...prev, food_offers:prev.food_offers.filter(o=>o.food_item_id!==id)}));
    setSaved('');
  }

  async function save(e) {
    e.preventDefault();
    if (lock.current || !form || !dirty) return;
    lock.current=true;
    setBusy(true); setError(''); setSaved('');
    try {
      const response = await api.put('/admin/home-promotions', payloadFor(form));
      accept(response);
      setSaved('Promotions saved. Customers will see the updated offers and regular prices after refreshing.');
    } catch(e) { setError(explain(e)); }
    finally { setBusy(false); lock.current=false; }
  }

  const offers = form?.food_offers || [];
  const selected = form?.featured_food_ids || [];
  const available = meals.filter(m=>m.is_available);
  const missing = selected.filter(id=>!byId.get(id)?.is_available);
  const eligible = o => {
    const meal=byId.get(o.food_item_id);
    return !!meal?.is_available && cents(o.offer_price)>0 && cents(o.offer_price)<cents(meal.price);
  };
  const liveCount=offers.filter(o=>form?.offer_enabled && o.is_active && eligible(o)).length;
  const addable=available.filter(m=>cents(m.price)>1 && !offers.some(o=>o.food_item_id===m.id));

  return (
    <div className="hp-admin">
      <div className="hp-heading">
        <div><h1>Home Promotions</h1><p>Manage special offers and popular meals on the customer app and website.</p></div>
        <div className="hp-actions">
          <button className="hp-secondary" type="button" onClick={()=>load()} disabled={busy}>
            <RefreshCw size={17}/>{dirty?'Discard & refresh':'Refresh'}
          </button>
          <button type="submit" form="hp-promotion-form" disabled={busy||!dirty}>
            <Save size={17}/> Save Promotions
          </button>
        </div>
      </div>
      {error && <p role="alert" className="hp-error">{error}</p>}
      {saved && <p role="status" className="hp-success">{saved}</p>}
      {dirty && <p role="status" className="hp-unsaved">Unsaved changes. Click Save Promotions to apply them.</p>}
      {!form ? <p>{busy?'Loading promotions...':'Settings unavailable. Click Refresh.'}</p> :
        <form id="hp-promotion-form" onSubmit={save}>
          <fieldset disabled={busy} className="hp-card">
            <div className="hp-section-heading">
              <div className="hp-section-title"><span className="hp-icon"><Tag size={20}/></span><div><h2>Special Offers</h2><p>{offers.length} configured / 8 maximum</p></div></div>
              <span className={'hp-pill '+(form.offer_enabled?'hp-on':'hp-off')}>{form.offer_enabled?liveCount+' live':'All paused'}</span>
            </div>
            <div className="hp-master">
              <div><strong>Enable food item offers</strong><p>Pause all discounts and hide the Special Offers section, without deleting the saved prices.</p></div>
              <label className="hp-switch" title={form.offer_enabled?'Pause all offers':'Enable offers'}>
                <input type="checkbox" aria-label="Enable food item offers" checked={form.offer_enabled} onChange={e=>change('offer_enabled',e.target.checked)}/>
                <span aria-hidden="true"></span>
              </label>
            </div>
            <label className="hp-field">Add food item to offers
              <select value="" disabled={offers.length>=8||!addable.length} onChange={e=>{
                const id=Number(e.target.value);
                if (id) change('food_offers',[...offers,{food_item_id:id,offer_price:'',is_active:true}]);
              }}>
                <option value="">{offers.length>=8?'Maximum 8 offers reached':addable.length?'Select food item...':'No more available food items'}</option>
                {addable.map(m=><option key={m.id} value={m.id}>{m.name} - {money(m.price)}</option>)}
              </select>
            </label>
            {offers.length === 0 ? <div className="hp-empty"><Tag size={25}/><strong>No offers configured</strong><span>Add an available food item and enter its discounted price.</span></div> :
              <div className="hp-offer-list">
                <div className="hp-offer-labels" aria-hidden="true"><span>Food item</span><span>Offer price</span><span>Status</span><span>Actions</span></div>
                {offers.map(o=>{
                  const meal=byId.get(o.food_item_id), valid=eligible(o);
                  const status=!o.is_active?'Inactive':!valid?'Needs attention':!form.offer_enabled?'Paused globally':'Active';
                  const live=status==='Active';
                  return <div className="hp-offer-row" key={o.food_item_id}>
                    <div className="hp-food">
                      <strong>{meal?.name || 'Deleted food item #'+o.food_item_id}</strong>
                      {meal&&<small>{meal.category || 'Food item'}</small>}
                      {meal&&<small>Regular price: {money(meal.price)}</small>}
                      {valid&&<small className="hp-saving">Save {money((cents(meal.price)-cents(o.offer_price))/100)}</small>}
                      {!valid&&o.is_active&&<small className="hp-attention">Food must be available and the offer below its regular price.</small>}
                    </div>
                    <label className="hp-field hp-price"><span>Offer price (INR)</span><input aria-label={'Offer price for '+(meal?.name||o.food_item_id)} required type="number" min="0.01" max="99999999.99" step="0.01" value={o.offer_price} onChange={e=>updateOffer(o.food_item_id,{offer_price:e.target.value})}/></label>
                    <div><span className={'hp-pill '+(live?'hp-on':status==='Needs attention'?'hp-warn':'hp-off')}>{status}</span></div>
                    <div className="hp-offer-actions">
                      <button type="button" className="hp-secondary" aria-label={(o.is_active?'Deactivate ':'Activate ')+(meal?.name||o.food_item_id)} disabled={!o.is_active&&!valid} onClick={()=>updateOffer(o.food_item_id,{is_active:!o.is_active})}>
                        {o.is_active?<CircleOff size={16}/>:<CheckCircle2 size={16}/>} {o.is_active?'Deactivate':'Activate'}
                      </button>
                      <button type="button" className="hp-danger" aria-label={'Remove '+(meal?.name||o.food_item_id)} onClick={()=>removeOffer(o.food_item_id)}>
                        <Trash2 size={16}/> Remove
                      </button>
                    </div>
                  </div>;
                })}
              </div>}
            <p className="hp-note">Offers apply to ordinary food orders only. Deactivating or removing an offer restores the regular food price. The offer section is hidden when no valid active offers remain.</p>
            <div className="hp-card-footer">
              <button type="submit" disabled={busy||!dirty}><Save size={17}/> Save Promotions</button>
            </div>
          </fieldset>
          <fieldset disabled={busy} className="hp-card">
            <div className="hp-section-heading"><div><h2>Popular This Week</h2><p>Choose up to eight available meals, or use automatic ranking.</p></div></div>
            <label className="hp-check"><input type="checkbox" checked={form.popular_enabled} onChange={e=>change('popular_enabled',e.target.checked)}/> Display popular meals</label>
            <div className="hp-selection"><strong>{selected.length}/8 selected</strong><button className="hp-secondary" type="button" onClick={()=>change('featured_food_ids',[])} disabled={!selected.length}>Use automatic ranking</button></div>
            <label className="hp-field">Find meal<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name or category"/></label>
            <div className="hp-meals">
              {missing.map(id=><label className="hp-check" key={id}><input type="checkbox" checked onChange={()=>change('featured_food_ids',selected.filter(x=>x!==id))}/> {byId.get(id)?.name||'Unavailable item #'+id} (remove)</label>)}
              {available.filter(m=>[m.name,m.category].join(' ').toLowerCase().includes(search.toLowerCase())).map(m=>
                <label className="hp-check" key={m.id}><input type="checkbox" checked={selected.includes(m.id)} disabled={!selected.includes(m.id)&&selected.length>=8} onChange={e=>change('featured_food_ids',e.target.checked?[...selected,m.id]:selected.filter(x=>x!==m.id))}/><span>{m.name}<small>{m.category} - {money(m.price)}</small></span></label>
              )}
            </div>
            <div className="hp-card-footer"><button type="submit" disabled={busy||!dirty}><Save size={17}/> Save Promotions</button></div>
          </fieldset>
        </form>}
    </div>
  );
}

import React,{useEffect,useState} from 'react';
import {get,imageUrl} from './api.js';

const draftKey='trimplate.subscription.meal-draft.v1';
export function readMealDraft(){
  try {
    const d=JSON.parse(sessionStorage.getItem(draftKey)||'null');
    if(d && /^[a-z0-9-]+$/.test(d.slug) && Array.isArray(d.ids)) return {slug:d.slug,ids:d.ids.filter(id=>Number.isInteger(id)&&id>0)};
  } catch {}
  return {slug:'',ids:[]};
}
export function saveMealDraft(slug,ids){
  try {sessionStorage.setItem(draftKey,JSON.stringify({slug,ids}));} catch {}
}
export function clearMealDraft(){try{sessionStorage.removeItem(draftKey);}catch{}}
export function MealSummary({meals}){
  if(!Array.isArray(meals)||!meals.length)return null;
  return <div style={{background:'#e5f3e8',padding:12,borderRadius:10,margin:'12px 0'}}><strong>Meal preferences</strong>{meals.map(m=><div key={m.meal_id}>{m.category}: {m.name}</div>)}<small>Subject to availability.</small></div>;
}
export function MealOptions({meals,ids,onChange}){
  const groups=new Map();
  for(const meal of meals||[]){
    const name=String(meal.category||'').trim(),key=name.toLowerCase(),id=Number(meal.id);
    if(!key||!Number.isInteger(id)||id<=0)continue;
    if(!groups.has(key))groups.set(key,{name,meals:[]});
    groups.get(key).meals.push(meal);
  }
  if(!groups.size)return <p>No meal options available.</p>;
  return <div style={{display:'grid',gap:12,margin:'12px 0'}}>
    {[...groups].map(([key,g])=>{
      const groupIds=g.meals.map(m=>Number(m.id));
      const selected=g.meals.find(m=>ids.includes(Number(m.id)));
      const choose=id=>onChange([...ids.filter(x=>!groupIds.includes(x)),...(id?[id]:[])]);
      return <details key={key} style={{border:'1px solid #d9e4dc',borderRadius:12,padding:14,background:'#fff'}}>
        <summary style={{cursor:'pointer',fontWeight:600,color:'#087842'}}>{g.name} · {selected?selected.name:g.meals.length+' options'}</summary>
        <div style={{display:'grid',gap:8,marginTop:12}}>
          <button type="button" className={selected?'secondary':''} onClick={()=>choose(null)} aria-pressed={!selected}>No preference</button>
          {g.meals.map(m=><button type="button" key={m.id} aria-pressed={ids.includes(Number(m.id))} className={ids.includes(Number(m.id))?'':'secondary'} onClick={()=>choose(Number(m.id))} style={{display:'flex',alignItems:'center',gap:12,textAlign:'left',whiteSpace:'normal'}}>
            {imageUrl(m.image_url)&&<img src={imageUrl(m.image_url)} alt="" style={{width:56,height:56,borderRadius:8,objectFit:'cover'}}/>}
            <span><strong>{m.name}</strong>{m.description&&<span style={{display:'block',fontWeight:400}}>{m.description}</span>}</span>
            {ids.includes(Number(m.id))&&<span aria-hidden="true">✓</span>}
          </button>)}
        </div>
      </details>;
    })}
  </div>;
}
export function BookingMealOptions({slug,ids,onChange}){
  const [state,set]=useState({loading:true,slug:''});
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const c=new AbortController();
    set({loading:true,slug});
    get('/special-menus/'+encodeURIComponent(slug),c.signal).then(m=>{if(!c.signal.aborted)set({slug,meals:m.meals||[]});}).catch(()=>{if(!c.signal.aborted)set({slug,error:true})});
    return ()=>c.abort();
  },[slug,retry]);
  if(state.loading||state.slug!==slug)return <p>Loading meal options…</p>;
  if(state.error)return <div>Unable to load meal options. <button type="button" className="secondary" onClick={()=>setRetry(n=>n+1)}>Retry</button>{ids.length>0&&<button type="button" className="secondary" onClick={()=>onChange([])}>Clear preferences</button>}</div>;
  const valid=new Set(state.meals.map(m=>Number(m.id)));
  return <><h3>Meal preferences (optional)</h3>{ids.some(id=>!valid.has(id))&&<p role="alert">Your menu has changed. <button type="button" onClick={()=>onChange(ids.filter(id=>valid.has(id)))}>Remove unavailable choices</button></p>}<MealOptions meals={state.meals} ids={ids} onChange={onChange}/><small>Preferences are subject to availability.</small></>;
}

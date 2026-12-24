import React, {useEffect, useState} from 'react';
import {get} from './api.js';
import {Add, money} from './shop.jsx';
import './home-promotions.css';

function MealCard({meal, cart, Photo}) {
  const href = '#/food/' + meal.id;
  return <article className="card">
    <a href={href} aria-label={'View ' + meal.name}><Photo url={meal.image_url || meal.image}/></a>
    <div className="cardbody">
      <small>{meal.category}</small>
      <h3><a href={href}>{meal.name}</a></h3>
      <p className="weekly-description">{meal.description}</p>
      <div className="price"><span>{meal.has_offer&&<s className="regular-price">{money(meal.original_price)}</s>} <strong>{money(meal.price)}</strong></span>{meal.calories != null && <span>{meal.calories} kcal</span>}</div>
      {meal.has_offer&&<span className="offer-saving">Save {money(meal.discount_amount)}</span>}
      <Add cart={cart} meal={meal}/>
    </div>
  </article>;
}

export function HomePromotions({cart, Photo}) {
  const [state,setState] = useState({loading:true,error:false,data:null});
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({loading:true,error:false,data:null});
    get('/home-promotions',controller.signal).then(data=>{
      if(!controller.signal.aborted)setState({loading:false,error:false,data});
    }).catch(()=>{
      if(!controller.signal.aborted)setState({loading:false,error:true,data:null});
    });
    return () => controller.abort();
  },[attempt]);
  if (state.loading) return <section className="home-promotions" aria-busy="true"><p role="status">Loading special offers and popular meals…</p></section>;
  if (state.error) return <section className="home-promotions"><div className="notice" role="alert">Unable to load offers and popular meals. <button type="button" onClick={()=>setAttempt(n=>n+1)}>Retry</button></div></section>;
  const {offer_enabled, offer_items = [], popular_enabled, popular_mode, popular_items = []} = state.data || {};
  return <>
    {offer_enabled && <section className="home-promotions" aria-labelledby="offer-heading">
      <div className="sectionhead"><h2 id="offer-heading">Special Offers</h2><a href="#/menu">View All Meals →</a></div>
      {offer_items.length ? <div className="grid offer-grid">{offer_items.map(meal=><MealCard key={meal.id} meal={meal} cart={cart} Photo={Photo}/>)}</div> : <p>No special food offers right now. Check back soon.</p>}
    </section>}
    {popular_enabled && <section className="home-promotions" aria-labelledby="weekly-heading">
      <div className="sectionhead">
        <h2 id="weekly-heading">Popular This Week</h2>
        <a href="#/menu">View All →</a>
      </div>
      {popular_mode === 'featured' && <p className="weekly-note">Featured selections by TrimPlate.</p>}
      {popular_mode === 'weekly' && <p className="weekly-note">Most ordered meals in the past 7 days.</p>}
      {popular_mode === 'discovery' && <p className="weekly-note">No weekly orders yet. Discover these available meals.</p>}
      {popular_items.length ? <div className="grid weekly-grid">{popular_items.map(meal=><MealCard key={meal.id} meal={meal} cart={cart} Photo={Photo}/>)}</div> : <p>No popular meals available yet. <a href="#/menu">Explore the menu</a>.</p>}
    </section>}
  </>;
}

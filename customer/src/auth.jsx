import { apiUrl } from './api.js';
import React,{useEffect,useState} from 'react';
import { TOKEN_KEY, readSessionToken, saveSessionToken, clearSessionToken, clearLegacySessionToken } from './session-storage.js';
export async function request(path,{method='GET',body,token,signal}={}){
 const r=await fetch(apiUrl('auth'+path),{method,signal,cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let j;try{j=await r.json()}catch{throw new Error('Unable to connect to TrimPlate. Please try again.');}
 if(!r.ok||j.success!==true){const e=new Error(r.status>=500?'Service temporarily unavailable. Please try again.':Object.values(j.errors||{}).flat()[0]||j.message||'Request failed.');e.status=r.status;const retry=Number(j.retry_after_seconds??r.headers.get('Retry-After'));e.retryAfterSeconds=Number.isFinite(retry)&&retry>0?Math.ceil(retry):null;throw e;}return j;
}
export function useAuth() {
 const [token,setToken]=useState(readSessionToken);
 const [user,setUser]=useState(null);
 const [loading,setLoading]=useState(!!token);
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 const currentToken=React.useRef(token);
 function changeToken(next) {
   currentToken.current=next;
   setToken(next);setUser(null);setLoading(!!next);setError('');
 }
 function clear(expected) {
   if(currentToken.current!==expected)return;
   const saved=readSessionToken();
   if(saved && saved!==expected){changeToken(saved);return;}
   clearSessionToken();
   changeToken(null);
 }
 useEffect(()=>{
   function sync(e){
     if(e.key!==TOKEN_KEY && e.key!==null)return;
     // Other tabs cannot restore a previously signed-out legacy token.
     clearLegacySessionToken();
     const next=readSessionToken();
     if(next!==currentToken.current)changeToken(next);
   }
   window.addEventListener('storage',sync);
   return()=>window.removeEventListener('storage',sync);
 },[]);
 useEffect(()=>{
   if(!token)return;
   const c=new AbortController();
   setLoading(true);setError('');
   request('/profile',{token,signal:c.signal}).then(j=>{
     if(c.signal.aborted||currentToken.current!==token)return;
     if(!j.user||!j.user.id)throw new Error('Unable to verify your account. Please retry.');
     setUser(j.user);
   }).catch(e=>{
     if(c.signal.aborted||currentToken.current!==token)return;
     if(e.status===401||e.status===403)clear(token);
     else setError('Unable to connect to your account. Your sign-in is saved. Please retry.');
   }).finally(()=>{
     if(!c.signal.aborted&&currentToken.current===token)setLoading(false);
   });
   return()=>c.abort();
 },[token,retry]);
 return {
   user,loading,error,token,
   retry:()=>setRetry(x=>x+1),
   login(j){
     if(typeof j.token!=='string'||!j.token||!j.user||!j.user.id)
       throw new Error('Invalid login response.');
     saveSessionToken(j.token);
     changeToken(j.token);setUser(j.user);
   },
   async updateProfile(body){
     try {
       const j=await request('/profile',{method:'PUT',body,token});
       if(currentToken.current!==token||!j.user||String(j.user.id)!==String(user?.id))
         throw new Error('Invalid profile response. Please refresh your account.');
       setUser(j.user);return j.user;
     }catch(e){
       if(e.status===401)clear(token);
       throw e;
     }
   },
   async logout(){
     try{await request('/logout',{method:'POST',token})}
     catch(e){if(e.status!==401)throw e}
     if(currentToken.current===token){clear(token);location.hash='/';}
   }
 };
}
export function Login({auth}) {
 const [phone,setPhone]=useState('');
 const [otp,setOtp]=useState('');
 const [sent,setSent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [until,setUntil]=useState(0);
 const [now,setNow]=useState(Date.now());
 const inFlight=React.useRef(false);
 const deadline=React.useRef(0);
 useEffect(()=>{
   const timer=setInterval(()=>setNow(Date.now()),250);
   return ()=>clearInterval(timer);
 },[]);
 const remaining=Math.max(0,Math.ceil((until-now)/1000));
 const clock=`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
 function setCooldown(seconds){
   const duration=Number(seconds);
   const wait=Number.isFinite(duration)&&duration>0?Math.ceil(duration):30;
   const start=Date.now();
   deadline.current=start+wait*1000;
   setNow(start);setUntil(deadline.current);
 }
 function resetCooldown(){deadline.current=0;setUntil(0);setNow(Date.now());}
 function changeNumber(){
   if(inFlight.current)return;
   setSent(false);setOtp('');setError('');setNotice('');resetCooldown();
 }
 async function send(){
   if(inFlight.current||Date.now()<deadline.current)return;
   setError('');setNotice('');
   if(!/^[6-9]\d{9}$/.test(phone)){setError('Enter a valid 10-digit mobile number.');return;}
   inFlight.current=true;setBusy(true);
   try{
     const j=await request('/send-otp',{method:'POST',body:{phone}});
     setSent(true);setOtp('');setCooldown(j.resend_after_seconds);
     setNotice('OTP sent to your mobile number.');
   }catch(e){
     const retry=Number(e.retryAfterSeconds);
     setCooldown(retry>0?retry:e.status===429?60:30);
     if(e.status===429&&retry>0)setSent(true);
     if(e.status===503)setOtp('');
     setError(e.message||'Unable to confirm OTP delivery. Please try again shortly.');
   }finally{inFlight.current=false;setBusy(false);}
 }
 async function submit(e){
   e.preventDefault();
   if(!sent){await send();return;}
   if(inFlight.current)return;
   setError('');setNotice('');
   if(!/^\d{6}$/.test(otp)){setError('Enter the six-digit OTP.');return;}
   inFlight.current=true;setBusy(true);
   try{
     auth.login(await request('/verify-otp',{method:'POST',body:{phone,otp}}));
     const next=new URLSearchParams(location.hash.split('?')[1]||'').get('next');
     location.hash=next&&/^(checkout|orders|my-subscriptions|subscribe\/\d+)$/.test(next)?'/'+next:'/profile';
   }catch(e){setError(e.message||'Unable to verify OTP. Please try again.');}
   finally{inFlight.current=false;setBusy(false);}
 }
 return <section className="auth-shell">
   <div className="auth-intro"><span className="eyebrow">WELCOME TO TRIMPLATE</span><h1>Good food.<br/>Better days.</h1><p>One account for your meals, subscriptions and orders.</p></div>
   <form className="card auth-form" onSubmit={submit}>
     <h2>{sent?'Verify mobile number':'Sign in or create account'}</h2>
     <p>{sent?'Enter the code for +91 '+phone:'Continue with your mobile number.'}</p>
     {!sent?<label>Mobile number<div className="phone-field"><span>+91</span><input required disabled={busy} inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={e=>{setPhone(e.target.value.replace(/\D/g,''));resetCooldown();setError('');}}/></div></label>:
       <>
         <label>Verification code<input required disabled={busy} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,''))}/></label>
         <div className="auth-links">
           <button type="button" className="secondary" disabled={busy} onClick={changeNumber}>Change number</button>
           <button type="button" className="secondary" disabled={busy||remaining>0} onClick={send}>{remaining>0?`Resend OTP in ${clock}`:'Resend OTP'}</button>
         </div>
       </>}
     {notice&&<p role="status" className="notice">{notice}</p>}
     {error&&<p role="alert" className="auth-error">{error}</p>}
     <button disabled={busy||(!sent&&remaining>0)} type="submit">{busy?'Please wait…':sent?'Verify & sign in':remaining>0?`Try again in ${clock}`:'Get OTP'}</button>
   </form>
 </section>;
}

export function Profile({auth}){
 if(auth.loading)return <p role="status">Checking your account…</p>;
 if(auth.error)return <section><p role="alert">{auth.error}</p><button onClick={auth.retry}>Retry</button></section>;
 if(!auth.user)return <Login auth={auth}/>;
 return <Account key={auth.user.id} auth={auth}/>;
}
function Account({auth}){
 const user=auth.user;
 const [name,setName]=useState(user.name||'');const [email,setEmail]=useState(user.email||'');
 const [editing,setEditing]=useState(false);const [busy,setBusy]=useState('');const [error,setError]=useState('');const [success,setSuccess]=useState('');
 function reset(){setName(user.name||'');setEmail(user.email||'');setError('');setSuccess('');}
 async function save(e){e.preventDefault();if(busy)return;setError('');setSuccess('');const n=name.trim(),m=email.trim();if(n.length<2||n.length>255){setError('Enter a name between 2 and 255 characters.');return;}if(m&&(m.length>255||!/^\S+@[^\s@]+\.[^\s@]+$/.test(m))){setError('Enter a valid email address.');return;}setBusy('save');try{const updated=await auth.updateProfile({name:n,email:m||null});setName(updated.name||'');setEmail(updated.email||'');setEditing(false);setSuccess('Your profile has been updated successfully.');}catch(e){setError(e.message||'Unable to update your profile. Please try again.');}finally{setBusy('');}}
 async function logout(){if(busy)return;setBusy('logout');setError('');setSuccess('');try{await auth.logout()}catch{setError('Logout could not be confirmed. Please retry.')}finally{setBusy('')}}
 return <section className="account-page"><div className="sectionhead"><div><span className="eyebrow">YOUR TRIMPLATE ACCOUNT</span><h1 className="pageheading">My Account</h1><p>Manage your personal details, meals and subscriptions.</p></div></div><div className="account-layout"><aside className="card account-side"><div className="account-avatar" aria-hidden="true">{(user.name||'U').trim().slice(0,1).toUpperCase()||'U'}</div><h2>{user.name}</h2><p>+91 {user.phone}</p><span className="account-verified">✓ Verified mobile</span><hr/><a href="#/orders">My Orders <span>→</span></a><a href="#/my-subscriptions">My Subscriptions <span>→</span></a><a href="#/menu">Explore food menu <span>→</span></a><button className="secondary account-logout" disabled={!!busy} onClick={logout}>{busy==='logout'?'Signing out…':'Sign out'}</button></aside><div className="account-main"><form className="card auth-form" onSubmit={save}><div className="sectionhead"><h2>Personal information</h2>{!editing&&<button type="button" className="secondary" disabled={!!busy} onClick={()=>{reset();setEditing(true)}}>Edit profile</button>}</div><p>Keep your contact details up to date.</p><label>Full name<input autoComplete="name" required minLength={2} maxLength={255} readOnly={!editing||!!busy} value={editing?name:user.name||''} onChange={e=>setName(e.target.value)}/></label><label>Email address (optional)<input type="email" autoComplete="email" maxLength={255} readOnly={!editing||!!busy} value={editing?email:user.email||''} placeholder="Not added" onChange={e=>setEmail(e.target.value)}/></label><label>Mobile number<input readOnly value={'+91 '+(user.phone||'')}/><small className="account-hint">Your mobile number is linked to OTP sign-in and cannot be changed here.</small></label>{error&&<p className="auth-error" role="alert">{error}</p>}{success&&<p className="account-success" role="status">{success}</p>}{editing&&<div className="actions"><button type="submit" disabled={!!busy}>{busy==='save'?'Saving…':'Save changes'}</button><button type="button" className="secondary" disabled={!!busy} onClick={()=>{reset();setEditing(false)}}>Cancel</button></div>}</form><div className="account-shortcuts"><a className="card cardbody" href="#/orders"><h3>My Orders →</h3><p>View order history and track deliveries.</p></a><a className="card cardbody" href="#/my-subscriptions"><h3>My Subscriptions →</h3><p>Manage meal plans and daily delivery schedules.</p></a></div></div></div></section>;
}

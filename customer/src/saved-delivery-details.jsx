import React, {useEffect, useRef, useState} from 'react';
import './saved-delivery-details.css';

const fields = ['customer_name', 'phone', 'delivery_address', 'pincode'];
const signature = form => JSON.stringify(fields.map(k => String(form[k] ?? '')));

function parseDetails(value) {
  if (!value || fields.some(k => typeof value[k] !== 'string')) return null;
  const result = Object.fromEntries(fields.map(k => [k, value[k].trim()]));
  if (!result.customer_name || result.customer_name.length > 150 ||
      !result.delivery_address || result.delivery_address.length > 1000 ||
      !/^[6-9][0-9]{9}$/.test(result.phone) || !/^[0-9]{6}$/.test(result.pincode)) return null;
  return result;
}

export function SavedDeliveryDetails({token, form, setForm, disabled}) {
  const [state, setState] = useState({token:null, loading:true, rows:[]});
  const [choice, setChoice] = useState(0);
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const current = useRef({form, disabled, token, revision:0, sig:signature(form)});
  const sig = signature(form);
  if (current.current.sig !== sig) current.current.revision++;
  current.current = {...current.current, form, disabled, token, sig};

  useEffect(() => {
    if (!token) return;
    const c = new AbortController();
    const initial = current.current;
    setState({token, loading:true, rows:[]});
    setChoice(0); setNotice('');
    let timer = setTimeout(() => c.abort('timeout'), 15000);
    let unmounted = false;
    (async () => {
      try {
        const r = await fetch('/api/saved-delivery-details', {
          cache:'no-store', signal:c.signal,
          headers:{Accept:'application/json', Authorization:'Bearer '+token},
        });
        const data = await r.json();
        if (!r.ok || data.success !== true || !Array.isArray(data.data)) throw Error('Invalid response');
        if (unmounted || c.signal.aborted || current.current.token !== token) return;
        const rows = data.data.map(parseDetails).filter(Boolean).slice(0,5);
        const now = current.current;
        if (rows.length && !now.disabled && initial.revision === now.revision &&
            !now.form.delivery_address?.trim() && !now.form.pincode?.trim()) {
          setForm(previous => {
            if (signature(previous) !== initial.sig || current.current.token !== token ||
                current.current.disabled) return previous;
            return {...previous, ...rows[0]};
          });
          setNotice('Last used delivery details filled. Review or edit below.');
        }
        setState({token, loading:false, rows});
      } catch {
        if (!unmounted && current.current.token === token)
          setState({token, loading:false, rows:[], failed:true});
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => { unmounted = true; clearTimeout(timer); c.abort(); };
  }, [token, retry, setForm]);

  if (!token) return null;
  if (state.token !== token || state.loading) return <p className="tp-saved-caption" role="status">Checking previous delivery details…</p>;
  if (state.failed) return <div className="tp-saved-fallback" role="status">
    <span>Saved addresses unavailable. Enter your address manually.</span>
    <button type="button" className="secondary" disabled={disabled} onClick={()=>setRetry(x=>x+1)}>Retry</button>
  </div>;
  if (!state.rows.length) return null;

  const selected = state.rows[choice] || state.rows[0];
  function reuse() {
    if (disabled || current.current.token !== token) return;
    setForm(previous=>({...previous,...selected}));
    setNotice('Saved delivery details filled. Review or edit below.');
  }

  return <div className="tp-saved-details">
    <div className="tp-saved-title">Saved delivery details</div>
    <p className="tp-saved-caption">Reuse a previous address or enter a new one below.</p>
    <label>
      Choose saved address
      <select aria-label="Choose saved address" value={choice} disabled={disabled} onChange={e=>setChoice(Number(e.target.value))}>
        {state.rows.map((row,i)=><option value={i} key={i}>{i===0?'Last used · ':''}{row.customer_name} — {row.delivery_address.slice(0,70)} ({row.pincode})</option>)}
      </select>
    </label>
    <div className="tp-saved-preview">{selected.customer_name} · {selected.phone}<br/>{selected.delivery_address}, {selected.pincode}</div>
    <button type="button" className="secondary" disabled={disabled} onClick={reuse}>Use saved address</button>
    {notice && <p className="tp-saved-caption" role="status">{notice}</p>}
  </div>;
}

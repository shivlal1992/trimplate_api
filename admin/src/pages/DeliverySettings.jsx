import { useEffect, useRef, useState } from 'react';
import { RefreshCw, Save, Truck } from 'lucide-react';
import api from '../api/api';
import './DeliverySettings.css';

const money = paise => (paise / 100).toLocaleString('en-IN', {style:'currency',currency:'INR'});
const asPaise = value => /^\d+(\.\d{1,2})?$/.test(value) ? Math.round(Number(value)*100) : NaN;
const toForm = data => ({
  fee: (data.fee_paise / 100).toFixed(2),
  minimum: (data.free_minimum_paise / 100).toFixed(2),
});
export default function DeliverySettings() {
  const [form, setForm] = useState({fee:'',minimum:''});
  const [saved, setSaved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const fee = asPaise(form.fee), minimum = asPaise(form.minimum);
  const valid = Number.isSafeInteger(fee) && fee >= 0 && fee <= 10000000 &&
    Number.isSafeInteger(minimum) && minimum >= 0 && minimum <= 100000000;
  async function load() {
    setLoading(true);setNotice('');setError('');
    try {
      const {data} = await api.get('/admin/delivery-settings');
      if (!data.success) throw Error('Unable to load settings');
      setSaved(data.data);setForm(toForm(data.data));
    } catch {setError('Could not load delivery settings. Please retry.');setSaved(null);}
    finally {setLoading(false);}
  }
  useEffect(()=>{load();},[]);
  async function save(event) {
    event.preventDefault();
    if (!valid || lock.current || !saved) return;
    lock.current=true;setSaving(true);setError('');setNotice('');
    try {
      const {data} = await api.put('/admin/delivery-settings', {
        fee_paise:fee,free_minimum_paise:minimum,
      });
      if (!data.success) throw Error('Could not save');
      setSaved(data.data);setForm(toForm(data.data));setNotice('Delivery settings saved. New checkouts will use this rule.');
    } catch(e) {
      setError(Object.values(e.response?.data?.errors||{}).flat()[0] ||
        'Could not confirm the update. Refresh the settings before trying again.');
    } finally {lock.current=false;setSaving(false);}
  }
  return <main className="content tp-delivery-settings">
    <div className="page-heading"><div><h1>Delivery Charge Settings</h1><p>Set the charge for new orders and subscription bookings.</p></div>
      <button className="outline-btn" type="button" onClick={load} disabled={loading||saving}><RefreshCw size={17}/> Refresh</button>
    </div>
    {error&&<div className="error-box" role="alert">{error}</div>}
    {notice&&<div className="success-box" role="status">{notice}</div>}
    {loading?<section className="panel form-card">Loading settings…</section>:saved&&
      <div className="tp-ds-grid">
        <section className="panel form-card">
          <h2 className="section-heading"><Truck size={22}/> Delivery pricing</h2>
          <form onSubmit={save}>
            <div className="tp-ds-fields">
              <label>Delivery charge (₹)<input type="number" min="0" max="100000" step="0.01" required value={form.fee} onChange={e=>setForm(f=>({...f,fee:e.target.value}))}/></label>
              <label>Free delivery minimum (₹)<input type="number" min="0" max="1000000" step="0.01" required value={form.minimum} onChange={e=>setForm(f=>({...f,minimum:e.target.value}))}/></label>
            </div>
            <p className="tp-ds-help">Below the minimum, the delivery charge applies. At or above it, delivery is free. Set either value to zero for free delivery on all orders.</p>
            <div className="form-actions"><button className="primary-btn" type="submit" disabled={!valid||saving}><Save size={17}/> {saving?'Saving…':'Save delivery settings'}</button></div>
          </form>
        </section>
        <section className="panel form-card tp-ds-preview">
          <h2 className="section-heading">Pricing preview</h2>
          {valid&&fee>0&&minimum>0?<><div><span>Below {money(minimum)}</span><strong>{money(fee)}</strong></div><div><span>{money(minimum)} and above</span><strong>Free delivery</strong></div></>:<p>{valid?'Free delivery on all orders.':'Enter valid amounts to preview.'}</p>}
          <p className="tp-ds-help">A subscription is charged once at booking, not per delivery. Existing orders and booked subscriptions are unchanged.</p>
        </section>
      </div>}
  </main>;
}

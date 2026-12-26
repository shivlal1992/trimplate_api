import { RefreshCw, CalendarClock, Truck } from 'lucide-react';
import { useCallback, useEffect, useState, useRef } from 'react';
import { getSubscriptionDeliveries, updateSubscriptionDelivery, getDeliveryPartners } from '../api/api';

const statuses = ['pending', 'assigned', 'preparing', 'out_for_delivery', 'delivered', 'skipped', 'cancelled'];
const isTrue = value => value === true || value === 1 || value === '1';
const isAvailable = p => isTrue(p?.is_active) && isTrue(p?.is_available);
const closed = d => ['delivered', 'cancelled'].includes(d.status);
const errorMessage = err => Object.values(err.response?.data?.errors || {}).flat().join(' ') || err.response?.data?.message || err.message || 'Request failed';

export default function SubscriptionDeliveries() {
  const [deliveries, setDeliveries] = useState([]);
  const [partners, setPartners] = useState([]);
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const loadData = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const [deliveryResponse, partnerResponse] = await Promise.all([
        getSubscriptionDeliveries({ ...(date ? { date } : {}), ...(status ? { status } : {}) }),
        getDeliveryPartners(),
      ]);
      if (request !== requestId.current) return;
      const d = deliveryResponse.data.data;
      const p = partnerResponse.data.data;
      setDeliveries(Array.isArray(d) ? d : d?.data || []);
      setPartners(Array.isArray(p) ? p : p?.data || []);
    } catch (err) {
      if (request === requestId.current) setError(errorMessage(err));
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [date, status]);

  useEffect(() => {
    loadData();
    return () => { requestId.current++; };
  }, [loadData]);

  const availablePartners = partners.filter(isAvailable);

  async function updateDelivery(delivery, data) {
    if (busyId !== null || closed(delivery)) return;
    if (data.delivery_partner_id != null && !availablePartners.some(p => Number(p.id) === Number(data.delivery_partner_id))) {
      setError('Please select an active, online delivery partner.');
      return;
    }
    setBusyId(delivery.id);
    setError('');
    try {
      await updateSubscriptionDelivery(delivery.id, data);
      await loadData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="content tp-scheduled-deliveries">
      <div className="page-heading">
        <div><h1>Subscription Deliveries</h1><p>Manage daily meal deliveries, schedules and partner assignments</p></div>
        <button className="outline-btn" disabled={loading || busyId !== null} onClick={loadData}><RefreshCw size={17} /> Refresh</button>
      </div>
      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="delivery-schedule-metrics">
        <div className="stat-card"><span className="stat-icon"><CalendarClock size={21} /></span><span>Matching deliveries</span><strong>{loading || error ? '—' : deliveries.length}</strong></div>
        <div className="stat-card"><span className="stat-icon"><Truck size={21} /></span><span>Online partners</span><strong>{loading || error ? '—' : availablePartners.length}</strong></div>
      </div>
      <section className="panel">
        <div className="orders-panel-heading"><div><h2>Delivery schedule</h2><p>Filter by date and status, then assign an online delivery partner.</p></div></div>
        <div className="toolbar scheduled-filters">
          <label>Delivery date<input type="date" value={date} disabled={busyId !== null} onChange={e => setDate(e.target.value)} /></label>
          <label>Status<select value={status} disabled={busyId !== null} onChange={e => setStatus(e.target.value)}>
            <option value="">All Status</option>
            {statuses.map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
          </select></label>
          {(date || status) && <button className="outline-btn" type="button" disabled={busyId !== null} onClick={() => {setDate('');setStatus('');}}>Clear filters</button>}
        </div>
        {loading ? <div className="empty-state">Loading deliveries...</div> : deliveries.length === 0 ? (
          <div className="empty-state"><CalendarClock size={36}/><h3>No deliveries found</h3><p>Try another date or status.</p></div>
        ) : (
          <div className="table-scroll">
            <table className="scheduled-deliveries-table">
              <thead><tr>{['ID','Date','Customer','Plan','Menu','Delivery Partner','Status'].map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{deliveries.map(delivery => {
                const currentId = String(delivery.delivery_partner_id ?? '');
                const current = partners.find(p => String(p.id) === currentId) || delivery.delivery_partner || delivery.deliveryPartner;
                const unavailableCurrent = currentId && !availablePartners.some(p => String(p.id) === currentId);
                const disabled = busyId !== null || closed(delivery);
                return (
                  <tr key={delivery.id}>
                    <td>#{delivery.id}</td>
                    <td>{delivery.delivery_date?.slice(0,10)}</td>
                    <td><strong>{delivery.subscription?.user?.name || 'Customer'}</strong></td>
                    <td>{delivery.subscription?.plan?.name || '-'}</td>
                    <td><span className="menu-type-pill">{delivery.subscription?.menu_type || '-'}</span></td>
                    <td>
                      <select aria-label={`Delivery partner for delivery ${delivery.id}`} disabled={disabled} value={currentId} onChange={e => updateDelivery(delivery,{delivery_partner_id:e.target.value ? Number(e.target.value) : null})}>
                        <option value="">Unassigned</option>
                        {unavailableCurrent && <option value={currentId} disabled>{current?.name || `Partner #${currentId}`} (Current - unavailable)</option>}
                        {availablePartners.map(p => <option key={p.id} value={String(p.id)}>{p.name} (Online)</option>)}
                      </select>
                    </td>
                    <td>
                      <select aria-label={`Status for delivery ${delivery.id}`} disabled={disabled} value={delivery.status} onChange={e => updateDelivery(delivery,{status:e.target.value})}>
                        {statuses.map(value => <option key={value} value={value}>{value.replaceAll('_',' ')}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

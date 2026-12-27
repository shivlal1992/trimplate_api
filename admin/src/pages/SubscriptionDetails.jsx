import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, CalendarCheck, UserRound, Truck, CreditCard, CheckCircle2, CalendarRange } from 'lucide-react';
import api, { getDeliveryPartners, updateSubscriptionDelivery, updateSubscriptionStatus, generateSubscriptionDeliveries } from '../api/api';
import { subscriptionStatuses, closedSubscription, assignableDelivery, onlinePartner, records, dateText, money, statusText, errorText } from './subscriptionHelpers';
import './SubscriptionWorkspace.css';

function Status({ value }) {
  return <span className={'tp-sub-status tp-sub-status-' + (value || 'unknown')}>{statusText(value)}</span>;
}

function Field({ label, children }) {
  return <div className="tp-sub-field"><span>{label}</span><strong>{children ?? '—'}</strong></div>;
}

function PartnerAssignment({ delivery, partners, enabled, busy, onSave }) {
  const current = String(delivery.delivery_partner_id ?? '');
  const [selected, setSelected] = useState(current);
  const available = partners.filter(onlinePartner);
  const known = partners.find(p => String(p.id) === current) || delivery.delivery_partner;
  const name = known?.name || (current ? 'Partner #' + current : 'Unassigned');
  const currentOnline = available.some(p => String(p.id) === current);
  const valid = !selected || available.some(p => String(p.id) === selected);
  if (!enabled) return <div><strong>{name}</strong>{known?.phone && <small>{known.phone}</small>}</div>;
  return (
    <div className="tp-sub-assignment">
      <select value={selected} disabled={busy} aria-label={'Delivery partner for ' + dateText(delivery.delivery_date)} onChange={e => setSelected(e.target.value)}>
        <option value="">Unassigned</option>
        {current && !currentOnline && <option value={current} disabled>{name} (Current – unavailable)</option>}
        {available.map(p => <option key={p.id} value={String(p.id)}>{p.name} (Online)</option>)}
      </select>
      <button type="button" className="primary-btn tp-sub-assign-btn" disabled={busy || current === selected || !valid} onClick={() => onSave(delivery, selected)}>
        {selected ? (current ? 'Reassign' : 'Assign') : 'Unassign'}
      </button>
    </div>
  );
}

function SubscriptionDetail({ id }) {
  const [detail, setDetail] = useState(null);
  const [partners, setPartners] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [error, setError] = useState('');
  const [partnerError, setPartnerError] = useState('');
  const [actionError, setActionError] = useState('');
  const [message, setMessage] = useState('');
  const version = useRef(0);
  const mounted = useRef(false);
  const mutation = useRef(false);

  const load = useCallback(async () => {
    const request = ++version.current;
    setLoading(true);
    setError('');
    setPartnerError('');
    const [dataResult, partnerResult] = await Promise.allSettled([
      api.get('/admin/subscriptions/' + encodeURIComponent(id) + '/details', { params: { page } }),
      getDeliveryPartners(),
    ]);
    if (request !== version.current || !mounted.current) return;
    try {
      if (dataResult.status === 'rejected') throw dataResult.reason;
      const data = dataResult.value.data?.data;
      if (!data?.subscription || String(data.subscription.id) !== String(id) || !Array.isArray(data.deliveries?.data)) throw new Error('Unexpected subscription response.');
      setDetail(data);
      setNewStatus(data.subscription.status);
    } catch (err) {
      setDetail(null);
      setError(errorText(err, 'Unable to load subscription details. Please retry.'));
    }
    try {
      if (partnerResult.status === 'rejected') throw partnerResult.reason;
      setPartners(records(partnerResult.value));
    } catch (err) {
      setPartners([]);
      setPartnerError(errorText(err, 'Unable to load delivery partners. Refresh before assigning.'));
    }
    setLoading(false);
  }, [id, page]);

  useEffect(() => { window.scrollTo(0, 0); }, []);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => { mounted.current = false; version.current++; };
  }, [load]);

  async function runAction(action, success) {
    if (mutation.current || loading || !detail) return;
    mutation.current = true;
    setBusy(true);
    setActionError('');
    setMessage('');
    try {
      await action();
      if (!mounted.current) return;
      setMessage(success);
      await load();
    } catch (err) {
      if (mounted.current) {
        setActionError(errorText(err, 'Could not confirm the update. Refresh before retrying.'));
        await load();
      }
    } finally {
      mutation.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const sub = detail?.subscription;
  const deliveries = detail?.deliveries?.data || [];
  const available = partners.filter(onlinePartner);
  const locked = loading || busy;
  const currentPage = detail?.deliveries?.current_page ?? page;
  const lastPage = detail?.deliveries?.last_page ?? 1;

  function assign(delivery, selected) {
    if (!sub || locked || partnerError || !assignableDelivery(sub.status, delivery.status)) return;
    if (!deliveries.some(row => row.id === delivery.id)) return;
    const current = String(delivery.delivery_partner_id ?? '');
    if (current === selected || (selected && !available.some(p => String(p.id) === selected))) return;
    if (current && !window.confirm((selected ? 'Reassign' : 'Unassign') + ' delivery #' + delivery.id + ' for ' + dateText(delivery.delivery_date) + '?')) return;
    runAction(
      () => updateSubscriptionDelivery(delivery.id, { delivery_partner_id: selected ? Number(selected) : null }),
      selected ? 'Delivery #' + delivery.id + ' assigned successfully.' : 'Delivery #' + delivery.id + ' unassigned.',
    );
  }

  function saveStatus() {
    if (!sub || locked || closedSubscription(sub.status) || newStatus === sub.status || !subscriptionStatuses.includes(newStatus)) return;
    if (!window.confirm('Change subscription #' + id + ' to ' + statusText(newStatus).toUpperCase() + '?')) return;
    runAction(() => updateSubscriptionStatus(id, newStatus), 'Subscription status updated.');
  }

  function generate() {
    if (!sub || sub.status !== 'active' || locked) return;
    if (!window.confirm('Generate any missing daily deliveries for subscription #' + id + '? Existing delivery records will be retained.')) return;
    runAction(() => generateSubscriptionDeliveries(id), 'Delivery schedule synchronized.');
  }

  return (
    <main className="content tp-subscriptions-page tp-sub-detail-page">
      <div className="page-heading">
        <div>
          <Link to="/subscriptions" className="tp-sub-back"><ArrowLeft size={17} /> Back to Subscriptions</Link>
          <h1>Subscription #{id}</h1>
          <p>Customer details, plan information and daily delivery assignments</p>
        </div>
        <button type="button" className="outline-btn" disabled={locked} onClick={load}><RefreshCw size={16} /> Refresh</button>
      </div>
      {message && <div className="tp-sub-success" role="status"><CheckCircle2 size={18} /> {message}</div>}
      {actionError && <div className="error-box" role="alert">{actionError}</div>}
      {error && <div className="error-box" role="alert">{error}</div>}
      {loading && !detail ? <div className="panel tp-sub-empty">Loading subscription details…</div> : !sub ? <button type="button" className="outline-btn" onClick={load} disabled={locked}>Retry</button> : (
        <>
          <div className="tp-sub-detail-grid">
            <section className="panel tp-sub-detail-card">
              <h2><CalendarCheck size={21} /> Subscription Details</h2>
              <Field label="Subscription status"><Status value={sub.status} /></Field>
              <Field label="Plan">{sub.plan_name || '—'}</Field>
              <Field label="Menu"><span className="tp-sub-menu-type">{sub.menu_type || '—'}</span></Field>
              <Field label="Meal preferences">{Array.isArray(sub.meal_preferences) && sub.meal_preferences.length ? sub.meal_preferences.map(m => <div key={m.meal_id}>{m.category}: {m.name}</div>) : 'No preference'}</Field>
              <Field label="Duration">{sub.plan_duration != null ? sub.plan_duration + ' days' : '—'}</Field>
              <Field label="Persons">{sub.persons}</Field>
              <Field label="Start date">{dateText(sub.start_date)}</Field>
              <Field label="End date">{dateText(sub.end_date)}</Field>
            </section>
            <section className="panel tp-sub-detail-card">
              <h2><UserRound size={21} /> Customer & Delivery Address</h2>
              <Field label="Name">{sub.customer_name || '—'}</Field>
              <Field label="Mobile">{sub.customer_phone || '—'}</Field>
              <Field label="Email">{sub.customer_email || '—'}</Field>
              <Field label="Delivery address">{sub.delivery_address || 'Not provided'}</Field>
              <Field label="Pincode">{sub.delivery_pincode || '—'}</Field>
            </section>
            <section className="panel tp-sub-detail-card">
              <h2><CreditCard size={21} /> Payment Details</h2>
              <Field label="Total amount"><span className="tp-sub-price">{money(sub.total_amount)}</span></Field>
              <Field label="Delivery charge">{money(sub.delivery_charge ?? 0)}</Field>
              <Field label="Payment status"><Status value={sub.payment_status} /></Field>
            </section>
            <section className="panel tp-sub-detail-card">
              <h2><CalendarRange size={21} /> Update Subscription</h2>
              {closedSubscription(sub.status) ? <p className="tp-sub-note">This subscription is closed. Its status cannot be changed.</p> : (
                <div className="tp-sub-status-form">
                  <label>Subscription status
                    <select value={newStatus} disabled={locked} onChange={e => setNewStatus(e.target.value)}>
                      {!subscriptionStatuses.includes(sub.status) && <option value={sub.status}>{statusText(sub.status)}</option>}
                      {subscriptionStatuses.map(s => <option key={s} value={s}>{statusText(s)}</option>)}
                    </select>
                  </label>
                  <button type="button" className="primary-btn" disabled={locked || newStatus === sub.status || !subscriptionStatuses.includes(newStatus)} onClick={saveStatus}>Save Status</button>
                </div>
              )}
            </section>
          </div>
          <section className="tp-sub-stats tp-sub-delivery-stats" aria-label="Daily delivery summary">
            {[
              ['Scheduled', detail.summary?.scheduled, CalendarRange, 'blue'],
              ['Unassigned', detail.summary?.unassigned, Truck, 'amber'],
              ['Out for Delivery', detail.summary?.out_for_delivery, Truck, 'blue'],
              ['Delivered', detail.summary?.delivered, CheckCircle2, 'green'],
            ].map(([label, value, Icon, tone]) => <article className={'tp-sub-stat tp-sub-tone-' + tone} key={label}><div><span className="tp-sub-stat-icon"><Icon size={18}/></span><span>{label}</span></div><strong>{value ?? '—'}</strong></article>)}
          </section>
          <section className="panel tp-sub-panel">
            <div className="tp-sub-panel-heading tp-sub-panel-actions">
              <div><h2><Truck size={20} /> Daily Delivery Schedule</h2><p>Assign an online delivery partner for each scheduled day.</p></div>
              {sub.status === 'active' && <button type="button" className="outline-btn" disabled={locked} onClick={generate}><CalendarCheck size={17} /> Generate Missing Deliveries</button>}
            </div>
            <div className="tp-sub-schedule-notice">
              {sub.status !== 'active' ? <div className="tp-sub-note">Activate this subscription before assigning delivery partners. Closed subscriptions are read-only here.</div> :
                <div className="tp-sub-note">{partnerError ? partnerError : available.length + ' active, online delivery partner(s) available. Delivered, cancelled, skipped and in-transit deliveries are not editable here.'}</div>}
              {partnerError && <button type="button" className="outline-btn" disabled={locked} onClick={load}>Retry partners</button>}
            </div>
            <div className="table-scroll">
              <table className="tp-sub-delivery-table">
                <thead><tr><th scope="col">Delivery</th><th scope="col">Scheduled Date</th><th scope="col">Status</th><th scope="col">Delivery Partner</th></tr></thead>
                <tbody>
                  {deliveries.length === 0 ? <tr><td colSpan={4} className="tp-sub-empty">{sub.status === 'active' ? 'No scheduled deliveries yet. Generate the missing delivery schedule.' : 'No daily deliveries found.'}</td></tr> :
                    deliveries.map(delivery => (
                      <tr key={delivery.id}>
                        <td><strong>#{delivery.id}</strong></td>
                        <td className="tp-sub-nowrap">{dateText(delivery.delivery_date)}</td>
                        <td><Status value={delivery.status} /></td>
                        <td>
                          <PartnerAssignment
                            key={delivery.id + ':' + delivery.delivery_partner_id + ':' + delivery.status + ':' + version.current}
                            delivery={delivery}
                            partners={partners}
                            enabled={!partnerError && assignableDelivery(sub.status, delivery.status)}
                            busy={locked}
                            onSave={assign}
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span>Page {currentPage} of {lastPage} · {detail.deliveries.total ?? deliveries.length} deliveries</span>
              <div>
                <button type="button" disabled={locked || currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
                <button type="button" disabled={locked || currentPage >= lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

export default function SubscriptionDetails() {
  const { id } = useParams();
  return <SubscriptionDetail key={id} id={id} />;
}

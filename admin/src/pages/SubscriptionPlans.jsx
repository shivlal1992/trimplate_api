import { RefreshCw, Pencil, Plus, Save, CalendarRange, Trash2 } from 'lucide-react';

import { useCallback, useEffect, useState } from 'react';
import {
  getAdminSubscriptionPlans,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  updateSubscriptionPlanStatus,
  deleteSubscriptionPlan,
} from '../api/api';

const emptyForm = {
  name: '',
  duration_days: '',
  price: '',
  is_active: true,
};

export default function SubscriptionPlans() {
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await getAdminSubscriptionPlans();
      setPlans(response.data.data || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Failed to load plans'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  function editPlan(plan) {
    setEditingId(plan.id);
    setForm({
      name: plan.name,
      duration_days: String(plan.duration_days),
      price: String(plan.price),
      is_active: Boolean(plan.is_active),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    const payload = {
      name: form.name.trim(),
      duration_days: Number(form.duration_days),
      price: Number(form.price),
      is_active: form.is_active,
    };

    try {
      if (editingId !== null) {
        await updateSubscriptionPlan(editingId, payload);
        setMessage('Plan updated successfully');
      } else {
        await createSubscriptionPlan(payload);
        setMessage('Plan created successfully');
      }

      resetForm();
      await loadPlans();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Failed to save plan'
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(plan) {
    setBusyId(plan.id);
    setError('');
    setMessage('');

    try {
      await updateSubscriptionPlanStatus(
        plan.id,
        !plan.is_active
      );
      setMessage('Plan status updated successfully');
      await loadPlans();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Failed to update status'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function removePlan(plan) {
    if (!window.confirm(`Delete "${plan.name}"?`)) return;

    setBusyId(plan.id);
    setError('');
    setMessage('');

    try {
      await deleteSubscriptionPlan(plan.id);
      setMessage('Plan deleted successfully');
      await loadPlans();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Unable to delete plan'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className="content tp-plans">
      <div className="page-heading">
        <div><h1>Subscription Plans</h1><p>Create and manage meal plan pricing and availability</p></div>
        <button className="outline-btn" type="button" onClick={loadPlans} disabled={loading}>
          <RefreshCw size={17} /> Refresh
        </button>
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}
      {message && <div className="success-box" role="status">{message}</div>}

      <section className="panel form-card" aria-labelledby="plan-form-title">
        <h2 id="plan-form-title" className="section-heading">
          {editingId !== null ? <Pencil size={20} /> : <Plus size={20} />}
          {editingId !== null ? 'Edit Plan' : 'Add New Plan'}
        </h2>
        <form onSubmit={handleSubmit}>
          <div className="plan-fields form-grid">
            <label>Plan Name
              <input required maxLength={255} value={form.name} onChange={e => setForm({...form,name:e.target.value})} placeholder="Healthy Plan" />
            </label>
            <label>Duration (Days)
              <input type="number" min="1" step="1" required value={form.duration_days} onChange={e => setForm({...form,duration_days:e.target.value})} placeholder="7" />
            </label>
            <label>Price (₹)
              <input type="number" min="0" step="0.01" required value={form.price} onChange={e => setForm({...form,price:e.target.value})} placeholder="599.00" />
            </label>
            <label className="checkbox-row plan-availability">
              <input type="checkbox" checked={form.is_active} onChange={e => setForm({...form,is_active:e.target.checked})} /> Active Plan
            </label>
          </div>
          <div className="form-actions">
            {editingId !== null && <button type="button" onClick={resetForm} className="outline-btn">Cancel</button>}
            <button type="submit" className="primary-btn" disabled={saving}><Save size={17} /> {saving ? 'Saving...' : editingId !== null ? 'Update Plan' : 'Create Plan'}</button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="orders-panel-heading"><div><h2>All Subscription Plans</h2><p>{loading ? 'Loading plans…' : `${plans.length} plans`}</p></div></div>
        {loading ? <div className="empty-state">Loading plans...</div> : plans.length === 0 ? (
          <div className="empty-state"><CalendarRange size={36} /><h3>No subscription plans available</h3><p>Create a plan using the form above.</p></div>
        ) : (
          <div className="table-scroll plan-table"><table>
            <thead><tr>{['ID','Plan','Duration','Price','Status','Actions'].map(heading => <th key={heading}>{heading}</th>)}</tr></thead>
            <tbody>{plans.map(plan => (
              <tr key={plan.id}>
                <td>#{plan.id}</td><td><strong>{plan.name}</strong></td><td>{plan.duration_days} Days</td>
                <td><strong className="amount-text">₹{Number(plan.price).toFixed(2)}</strong></td>
                <td><span className={`status ${plan.is_active ? 'status-active' : ''}`}>{plan.is_active ? 'Active' : 'Inactive'}</span></td>
                <td><div className="food-actions">
                  <button type="button" onClick={() => editPlan(plan)} className="outline-btn"><Pencil size={15} /> Edit</button>
                  <button type="button" disabled={busyId === plan.id} onClick={() => toggleStatus(plan)} className="outline-btn">{plan.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button type="button" disabled={busyId === plan.id} onClick={() => removePlan(plan)} className="outline-btn food-delete-btn" aria-label={`Delete ${plan.name}`}><Trash2 size={15} /></button>
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </main>
  );
}

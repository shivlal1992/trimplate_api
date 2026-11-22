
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

  const inputStyle = {
    padding: '12px',
    border: '1px solid #d5e1da',
    borderRadius: '8px',
    width: '100%',
    boxSizing: 'border-box',
  };

  const buttonStyle = {
    padding: '10px 16px',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
  };

  return (
    <main style={{ padding: 32 }}>
      <h1>Subscription Plans Management</h1>
      <p>Create and manage TrimPlate subscription plans</p>

      {error && (
        <p role="alert" style={{ color: '#b91c1c' }}>
          {error}
        </p>
      )}

      {message && (
        <p role="status" style={{ color: '#008747' }}>
          {message}
        </p>
      )}

      <section style={{
        background: '#fff',
        padding: 24,
        borderRadius: 14,
        marginTop: 24,
        marginBottom: 24,
      }}>
        <h2>{editingId !== null ? 'Edit Plan' : 'Add New Plan'}</h2>

        <form onSubmit={handleSubmit}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 16,
          }}>
            <label>
              Plan Name
              <input
                style={inputStyle}
                required
                maxLength={255}
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
                placeholder="Fitness Plan"
              />
            </label>

            <label>
              Duration (Days)
              <input
                style={inputStyle}
                type="number"
                min="1"
                step="1"
                required
                value={form.duration_days}
                onChange={(e) =>
                  setForm({ ...form, duration_days: e.target.value })
                }
              />
            </label>

            <label>
              Price (₹)
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="0.01"
                required
                value={form.price}
                onChange={(e) =>
                  setForm({ ...form, price: e.target.value })
                }
              />
            </label>
          </div>

          <label style={{ display: 'block', marginTop: 20 }}>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) =>
                setForm({ ...form, is_active: e.target.checked })
              }
            />
            {' '}Active Plan
          </label>

          <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                ...buttonStyle,
                background: '#008747',
                color: '#fff',
              }}
            >
              {saving ? 'Saving...' :
                editingId !== null ? 'Update Plan' : 'Create Plan'}
            </button>

            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                style={buttonStyle}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section style={{
        background: '#fff',
        padding: 24,
        borderRadius: 14,
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          <h2>All Subscription Plans</h2>
          <button
            type="button"
            onClick={loadPlans}
            style={buttonStyle}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p>Loading plans...</p>
        ) : plans.length === 0 ? (
          <p>No subscription plans available.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
            }}>
              <thead>
                <tr>
                  {['ID', 'Plan', 'Duration', 'Price', 'Status', 'Actions']
                    .map((heading) => (
                      <th key={heading} style={{ padding: 12 }}>
                        {heading}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => (
                  <tr key={plan.id} style={{
                    borderTop: '1px solid #e5e7eb',
                  }}>
                    <td style={{ padding: 12 }}>{plan.id}</td>
                    <td style={{ padding: 12 }}>{plan.name}</td>
                    <td style={{ padding: 12 }}>
                      {plan.duration_days} Days
                    </td>
                    <td style={{ padding: 12 }}>
                      ₹{Number(plan.price).toFixed(2)}
                    </td>
                    <td style={{ padding: 12 }}>
                      {plan.is_active ? 'Active' : 'Inactive'}
                    </td>
                    <td style={{ padding: 12 }}>
                      <div style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}>
                        <button
                          type="button"
                          onClick={() => editPlan(plan)}
                          style={buttonStyle}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === plan.id}
                          onClick={() => toggleStatus(plan)}
                          style={buttonStyle}
                        >
                          {plan.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === plan.id}
                          onClick={() => removePlan(plan)}
                          style={{
                            ...buttonStyle,
                            color: '#b91c1c',
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

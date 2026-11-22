
import { useEffect, useState } from 'react';
import {
  Truck, Plus, RefreshCw, Pencil, Trash2,
  Save, X
} from 'lucide-react';

import {
  getDeliveryPartners,
  createDeliveryPartner,
  updateDeliveryPartner,
  deleteDeliveryPartner,
} from '../api/api';

const emptyForm = {
  name: '',
  phone: '',
  email: '',
  vehicle_type: '',
  vehicle_number: '',
  is_active: true,
};

export default function DeliveryPartners() {
  const [partners, setPartners] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadPartners() {
    setLoading(true);
    setError('');

    try {
      const response = await getDeliveryPartners();
      setPartners(response.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message ||
        'Failed to load delivery partners');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPartners();
  }, []);

  function openAdd() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
    setError('');
    setSuccess('');
  }

  function openEdit(partner) {
    setEditingId(partner.id);
    setForm({
      name: partner.name || '',
      phone: partner.phone || '',
      email: partner.email || '',
      vehicle_type: partner.vehicle_type || '',
      vehicle_number: partner.vehicle_number || '',
      is_active: Boolean(partner.is_active),
    });
    setShowForm(true);
    setError('');
    setSuccess('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      if (editingId) {
        await updateDeliveryPartner(editingId, form);
      } else {
        await createDeliveryPartner(form);
      }

      setSuccess(editingId
        ? 'Delivery partner updated successfully.'
        : 'Delivery partner added successfully.');

      setShowForm(false);
      setEditingId(null);
      setForm({ ...emptyForm });
      await loadPartners();
    } catch (err) {
      const errors = err.response?.data?.errors;
      setError(
        (errors && Object.values(errors).flat().join(' ')) ||
        err.response?.data?.message ||
        'Failed to save delivery partner'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(partner) {
    if (!window.confirm(`Delete ${partner.name}?`)) return;

    setError('');
    setSuccess('');

    try {
      await deleteDeliveryPartner(partner.id);
      setSuccess('Delivery partner deleted successfully.');
      await loadPartners();
    } catch (err) {
      setError(err.response?.data?.message ||
        'Failed to delete delivery partner');
    }
  }

  async function toggleActive(partner) {
    setError('');
    setSuccess('');

    try {
      await updateDeliveryPartner(partner.id, {
        is_active: !partner.is_active,
      });
      setSuccess('Availability updated successfully.');
      await loadPartners();
    } catch (err) {
      setError(err.response?.data?.message ||
        'Failed to update availability');
    }
  }

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <h1>Delivery Management</h1>
          <p>Manage TrimPlate delivery partners</p>
        </div>

        <div className="delivery-actions">
          <button className="outline-btn" onClick={loadPartners}>
            <RefreshCw size={17} /> Refresh
          </button>
          <button className="primary-btn" onClick={openAdd}>
            <Plus size={17} /> Add Delivery Partner
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {success && <div className="success-box">{success}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon green">
            <Truck size={24} />
          </div>
          <span>Total Delivery Partners</span>
          <strong>{partners.length}</strong>
        </div>
        <div className="stat-card">
          <span>Active Partners</span>
          <strong>
            {partners.filter(p => p.is_active).length}
          </strong>
        </div>
        <div className="stat-card">
          <span>Inactive Partners</span>
          <strong>
            {partners.filter(p => !p.is_active).length}
          </strong>
        </div>
      </div>

      {showForm && (
        <section className="panel delivery-form-panel">
          <div className="delivery-form-heading">
            <h2>
              {editingId ? 'Edit Delivery Partner' : 'Add Delivery Partner'}
            </h2>
            <button className="outline-btn"
              onClick={() => setShowForm(false)}>
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave}>
            <div className="delivery-form-grid">
              {[
                ['name', 'Partner Name', true],
                ['phone', 'Mobile Number', true],
                ['email', 'Email Address', false],
                ['vehicle_type', 'Vehicle Type', false],
                ['vehicle_number', 'Vehicle Number', false],
              ].map(([field, label, required]) => (
                <label key={field}>
                  {label}
                  <input
                    type={field === 'email' ? 'email' : 'text'}
                    value={form[field]}
                    required={required}
                    onChange={(e) =>
                      setForm(prev => ({
                        ...prev,
                        [field]: e.target.value
                      }))
                    }
                  />
                </label>
              ))}
            </div>

            <label className="delivery-checkbox">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm(prev => ({
                    ...prev,
                    is_active: e.target.checked
                  }))
                }
              />
              Active Delivery Partner
            </label>

            <div className="delivery-actions">
              <button type="button" className="outline-btn"
                onClick={() => setShowForm(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-btn"
                disabled={saving}>
                <Save size={17} />
                {saving ? 'Saving...' : 'Save Partner'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="delivery-panel-heading">
          <h2>Delivery Partners</h2>
          <p>{partners.length} registered partners</p>
        </div>

        {loading ? (
          <p className="delivery-empty">Loading partners...</p>
        ) : partners.length === 0 ? (
          <p className="delivery-empty">No delivery partners found.</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>Vehicle</th>
                  <th>Assigned Orders</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {partners.map(partner => (
                  <tr key={partner.id}>
                    <td><strong>{partner.name}</strong></td>
                    <td>{partner.phone}</td>
                    <td>
                      {partner.vehicle_type || '-'}
                      {partner.vehicle_number
                        ? ` (${partner.vehicle_number})` : ''}
                    </td>
                    <td>{partner.orders_count ?? 0}</td>
                    <td>
                      <label className="delivery-checkbox">
                        <input
                          type="checkbox"
                          checked={Boolean(partner.is_active)}
                          onChange={() => toggleActive(partner)}
                        />
                        {partner.is_active ? 'Active' : 'Inactive'}
                      </label>
                    </td>
                    <td>
                      <div className="delivery-actions">
                        <button className="outline-btn"
                          onClick={() => openEdit(partner)}>
                          <Pencil size={16} /> Edit
                        </button>
                        <button className="outline-btn"
                          onClick={() => handleDelete(partner)}>
                          <Trash2 size={16} />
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

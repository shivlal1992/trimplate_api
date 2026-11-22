
import { useEffect, useState } from 'react';
import {
  Plus, Pencil, Trash2, RefreshCw, Save, X
} from 'lucide-react';

import {
  getAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
} from '../api/api';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadCategories() {
    setLoading(true);
    setError('');

    try {
      const response = await getAdminCategories();
      const result = response.data.data;
      setCategories(
        Array.isArray(result) ? result : result?.data || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to load categories'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCategories();
  }, []);

  function openAdd() {
    setName('');
    setEditingId(null);
    setShowForm(true);
    setError('');
  }

  function openEdit(category) {
    setName(category.name);
    setEditingId(category.id);
    setShowForm(true);
    setError('');
  }

  async function handleSave(e) {
    e.preventDefault();

    if (!name.trim()) return;

    setSaving(true);
    setError('');
    setMessage('');

    try {
      if (editingId !== null) {
        await updateAdminCategory(editingId, {
          name: name.trim(),
        });
        setMessage('Category updated successfully.');
      } else {
        await createAdminCategory({
          name: name.trim(),
        });
        setMessage('Category added successfully.');
      }

      setShowForm(false);
      setName('');
      setEditingId(null);
      await loadCategories();
    } catch (err) {
      setError(
        err.response?.data?.errors?.name?.[0] ||
        err.response?.data?.message ||
        'Failed to save category'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(category) {
    if (!window.confirm(
      `Delete category "${category.name}"?`
    )) return;

    setError('');
    setMessage('');

    try {
      await deleteAdminCategory(category.id);
      setMessage('Category deleted successfully.');
      await loadCategories();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to delete category'
      );
    }
  }

  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <h1>Food Categories Management</h1>
          <p>Manage TrimPlate food categories</p>
        </div>

        <div className="food-actions">
          <button
            className="outline-btn"
            onClick={loadCategories}
          >
            <RefreshCw size={17} /> Refresh
          </button>

          <button
            className="primary-btn"
            onClick={openAdd}
          >
            <Plus size={17} /> Add Category
          </button>
        </div>
      </div>

      {message && (
        <div className="success-box">{message}</div>
      )}

      {error && (
        <div className="error-box">{error}</div>
      )}

      {showForm && (
        <section className="panel" style={{
          padding: 24,
          marginBottom: 24,
        }}>
          <div className="page-heading">
            <h2>
              {editingId !== null
                ? 'Edit Category'
                : 'Add Category'}
            </h2>

            <button
              className="outline-btn"
              onClick={() => setShowForm(false)}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSave}>
            <label>
              Category Name *
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter category name"
                style={{
                  display: 'block',
                  padding: 12,
                  marginTop: 10,
                  marginBottom: 16,
                  width: '100%',
                  maxWidth: 400,
                }}
              />
            </label>

            <button
              type="submit"
              className="primary-btn"
              disabled={saving}
            >
              <Save size={17} />
              {saving ? 'Saving...' : 'Save Category'}
            </button>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="orders-panel-heading">
          <div>
            <h2>Food Categories</h2>
            <p>{categories.length} categories</p>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">
            Loading categories...
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category Name</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td>#{category.id}</td>
                    <td>
                      <strong>{category.name}</strong>
                    </td>
                    <td>
                      <div className="food-actions">
                        <button
                          className="outline-btn"
                          onClick={() => openEdit(category)}
                        >
                          <Pencil size={16} /> Edit
                        </button>

                        <button
                          className="outline-btn food-delete-btn"
                          onClick={() => handleDelete(category)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {categories.length === 0 && (
              <div className="empty-state">
                No categories found.
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

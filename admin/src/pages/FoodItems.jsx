
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  RefreshCw,
  UtensilsCrossed,
  X,
  Save,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  CircleOff,
} from 'lucide-react';

import {
  getAdminFoodItems,
  getFoodCategories,
  createFoodItem,
  updateFoodItem,
  deleteFoodItem,
  updateFoodAvailability,
  uploadFoodImage,
} from '../api/api';
import MenuImage from '../components/MenuImage';
import { DEFAULT_MEAL_CATEGORIES } from './mealCategories.mjs';


const emptyForm = {
  name: '',
  category: '',
  menu_type: '',
  description: '',
  price: '',
  calories: '',
  image_url: '',
  is_available: true,
};

const money = (value) =>
  `₹${Number(value || 0).toFixed(2)}`;

export default function FoodItems() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });

  const [refreshKey, setRefreshKey] = useState(0);
  const dialogRef = useRef(null);
  const cannotClose = useRef(false);
  useEffect(() => { cannotClose.current = saving || uploading; }, [saving, uploading]);

  useEffect(() => {
    if (!modalOpen) return;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll(
      'button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href]'
    ) || []).filter(el => el.getClientRects().length);
    dialog?.querySelector('input:not([type="file"])')?.focus();
    const keydown = event => {
      if (event.key === 'Escape' && !cannotClose.current) {
        event.preventDefault();
        setModalOpen(false);
        setError('');
      }
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0], last = elements[elements.length - 1];
      if (!first) return;
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [modalOpen]);

  // ========================================
  // SEARCH DEBOUNCE
  // ========================================

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  // ========================================
  // LOAD CATEGORIES
  // ========================================

  const loadCategories = useCallback(async () => {
    try {
      const response = await getFoodCategories();

      setCategories(response.data.data || []);
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  }, []);

  // ========================================
  // LOAD FOOD ITEMS
  // ========================================

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError('');

      try {
        const response = await getAdminFoodItems({
          page,
          per_page: 20,
          ...(query ? { search: query } : {}),
          ...(category ? { category } : {}),
        });

        if (!active) return;

        const result = response.data.data;

        setItems(result.data || []);
        setTotal(result.total || 0);
        setLastPage(result.last_page || 1);
      } catch (err) {
        if (!active) return;

        setError(
          err.response?.data?.message ||
          'Failed to load food items'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [page, query, category, refreshKey]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories, refreshKey]);

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  // ========================================
  // OPEN ADD MODAL
  // ========================================

  function openAdd() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError('');
    setMessage('');
    setModalOpen(true);
  }

  // ========================================
  // OPEN EDIT MODAL
  // ========================================

  function openEdit(item) {
    setEditingId(item.id);

    setForm({
      name: item.name || '',
      category: item.category || '',
      menu_type: item.menu_type || '',
      description: item.description || '',
      price: item.price ?? '',
      calories: item.calories ?? '',
      image_url: item.image_url || '',
      is_available: Boolean(item.is_available),
    });

    setError('');
    setMessage('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving || uploading) return;

    setModalOpen(false);
    setError('');
  }

  function change(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // ========================================
  // UPLOAD FOOD IMAGE
  // ========================================

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];

    if (!file || uploading) return;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Only JPG, PNG and WebP images are allowed.');
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('Image size must not exceed 2 MB.');
      event.target.value = '';
      return;
    }

    setUploading(true);
    setError('');

    try {
      const response = await uploadFoodImage(file);

      const imageUrl = response.data?.data?.image_url;

      if (!imageUrl) {
        throw new Error('Image URL missing from server response');
      }

      setForm((previous) => ({
        ...previous,
        image_url: imageUrl,
      }));
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Image upload failed'
      );
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }

  // ========================================
  // SAVE FOOD ITEM
  // ========================================

  async function handleSave(event) {
    event.preventDefault();

    if (saving || uploading) return;

    setSaving(true);
    setError('');
    setMessage('');

    const payload = {
      ...form,
      name: form.name.trim(),
      category: form.category.trim(),
      menu_type: form.menu_type || null,
      description: form.description || null,
      price: Number(form.price),
      calories:
        form.calories === ''
          ? null
          : Number(form.calories),
      image_url: form.image_url || null,
    };

    try {
      if (editingId !== null) {
        await updateFoodItem(editingId, payload);

        setMessage('Food item updated successfully.');
      } else {
        await createFoodItem(payload);

        setMessage('Food item added successfully.');
      }

      setModalOpen(false);
      refresh();
    } catch (err) {
      const errors = err.response?.data?.errors;

      setError(
        errors
          ? Object.values(errors).flat().join(' ')
          : err.response?.data?.message ||
            'Failed to save food item'
      );
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // UPDATE AVAILABILITY
  // ========================================

  async function handleAvailability(item) {
    setBusyId(item.id);
    setError('');
    setMessage('');

    try {
      await updateFoodAvailability(
        item.id,
        !item.is_available
      );

      setMessage('Food availability updated.');
      refresh();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Failed to update availability'
      );
    } finally {
      setBusyId(null);
    }
  }

  // ========================================
  // DELETE FOOD ITEM
  // ========================================

  async function handleDelete(item) {
    if (
      !window.confirm(
        `Delete "${item.name}"? This cannot be undone.`
      )
    ) {
      return;
    }

    setBusyId(item.id);
    setError('');
    setMessage('');

    try {
      await deleteFoodItem(item.id);

      setMessage('Food item deleted successfully.');
      refresh();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Cannot delete this food item.'
      );
    } finally {
      setBusyId(null);
    }
  }

  // ========================================
  // UI
  // ========================================

  return (
    <main className="content food-items-page">
      <div className="page-heading">
        <div>
          <h1>Food Items Management</h1>
          <p>Manage TrimPlate food menu and availability</p>
        </div>

        <div className="food-actions">
          <button
            className="outline-btn"
            onClick={refresh}
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <button
            className="primary-btn"
            onClick={openAdd}
          >
            <Plus size={18} />
            Add Food Item
          </button>
        </div>
      </div>

      {message && (
        <div className="success-box">{message}</div>
      )}

      {error && !modalOpen && (
        <div className="error-box">{error}</div>
      )}

      {/* STATISTICS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon green">
            <UtensilsCrossed size={24} />
          </div>

          <span>Matching Food Items</span>
          <strong>{loading ? '—' : total}</strong>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><CheckCircle2 size={24} /></div>
          <span>Available on this page</span>
          <strong>{loading ? '—' : items.filter(item => Boolean(item.is_available)).length}</strong>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange"><CircleOff size={24} /></div>
          <span>Unavailable on this page</span>
          <strong>{loading ? '—' : items.filter(item => !item.is_available).length}</strong>
        </div>
      </div>

      {/* FOOD TABLE */}

      <section className="panel">
        <div className="orders-panel-heading">
          <div>
            <h2>Food Menu</h2>
            <p>{total} matching food items</p>
          </div>
        </div>

        <div className="toolbar">
          <div className="search-field">
            <Search size={19} />

            <input
              type="search"
              aria-label="Search food name"
              placeholder="Search food name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter food category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>

            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="empty-state">
            Loading food items...
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <UtensilsCrossed size={40} />
            <h3>No food items found</h3>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="food-items-table">
              <thead>
                <tr>
                  <th>Food Item</th>
                  <th>Category</th>
                  <th>Menu Type</th>
                  <th>Price</th>
                  <th>Calories</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="food-name-cell">
                        <MenuImage value={item.image_url} alt={item.name} className="food-thumb" fallbackClassName="food-placeholder" />

                        <strong>{item.name}</strong>
                      </div>
                    </td>

                    <td>{item.category || '-'}</td>

                    <td><span className="menu-type-pill">{item.menu_type || '—'}</span></td>

                    <td>
                      <strong>{money(item.price)}</strong>
                    </td>

                    <td>{item.calories ?? '-'}</td>

                    <td>
                      <label className="availability-label">
                        <input
                          type="checkbox"
                          checked={Boolean(item.is_available)}
                          disabled={busyId === item.id}
                          onChange={() =>
                            handleAvailability(item)
                          }
                        />

                        <span>
                          {item.is_available
                            ? 'Available'
                            : 'Unavailable'}
                        </span>
                      </label>
                    </td>

                    <td>
                      <div className="food-actions">
                        <button
                          className="outline-btn"
                          disabled={busyId === item.id}
                          onClick={() => openEdit(item)}
                        >
                          <Pencil size={16} />
                          Edit
                        </button>

                        <button
                          className="outline-btn food-delete-btn"
                          disabled={busyId === item.id}
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete ${item.name}`}
                        >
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

        <div className="pagination">
          <span>
            Page {page} of {lastPage}
          </span>

          <div>
            <button
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>

            <button
              disabled={loading || page >= lastPage}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* ADD / EDIT MODAL */}

      {modalOpen && (
        <div
          className="food-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="food-modal"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              editingId !== null
                ? 'Edit Food Item'
                : 'Add Food Item'
            }
            onClick={(e) => e.stopPropagation()}
          >
            <div className="food-modal-header">
              <h2>
                {editingId !== null
                  ? 'Edit Food Item'
                  : 'Add Food Item'}
              </h2>

              <button
                type="button"
                className="food-icon-btn"
                aria-label="Close food item form"
                disabled={saving || uploading}
                onClick={closeModal}
              >
                <X size={22} />
              </button>
            </div>

            {error && (
              <div className="error-box">{error}</div>
            )}

            <form onSubmit={handleSave}>
              <div className="food-form-grid">

                <label>
                  Food Name *
                  <input
                    required
                    value={form.name}
                    onChange={(e) =>
                      change('name', e.target.value)
                    }
                    placeholder="Enter food name"
                  />
                </label>

                <label>
                  Category *
                  <input
                    required
                    list="food-category-options"
                    value={form.category}
                    onChange={(e) =>
                      change('category', e.target.value)
                    }
                    placeholder="Select or enter category"
                  />

                  <datalist id="food-category-options">
                    {[...new Set([...DEFAULT_MEAL_CATEGORIES, ...categories])].map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </label>

                <label>
                  Menu Type
                  <input
                    list="food-menu-type-options"
                    value={form.menu_type}
                    onChange={(e) =>
                      change('menu_type', e.target.value)
                    }
                    placeholder="Choose or enter menu type"
                  />
                  <datalist id="food-menu-type-options">
                    {[...new Set(['all', 'diet', 'gym', ...items.map(item => item.menu_type).filter(Boolean)])].map(type => <option key={type} value={type} />)}
                  </datalist>
                </label>

                <label>
                  Price (₹) *
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) =>
                      change('price', e.target.value)
                    }
                  />
                </label>

                <label>
                  Calories
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.calories}
                    onChange={(e) =>
                      change('calories', e.target.value)
                    }
                  />
                </label>

                {/* FOOD IMAGE UPLOAD */}

                <div className="food-full-width food-image-field">
                  <label htmlFor="food-image-upload">
                    <ImageIcon
                      size={18}
                      style={{ verticalAlign: 'middle' }}
                    />
                    {' '}Food Image
                  </label>

                  <input
                    id="food-image-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploading || saving}
                  />

                  <p className="food-image-help">
                    JPG, PNG or WebP. Maximum 2 MB.
                  </p>

                  {uploading && (
                    <div className="food-uploading">
                      <Upload size={17} />
                      Uploading image...
                    </div>
                  )}

                  {form.image_url && (
                    <div className="food-image-preview">
                      <MenuImage value={form.image_url} alt="Food preview" className="food-preview-image" fallbackClassName="food-placeholder" />

                      <button
                        type="button"
                        className="outline-btn"
                        disabled={uploading || saving}
                        onClick={() =>
                          change('image_url', '')
                        }
                      >
                        <Trash2 size={15} />
                        Remove Image
                      </button>
                    </div>
                  )}
                </div>

                <label className="food-full-width">
                  Description
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      change('description', e.target.value)
                    }
                    placeholder="Food description"
                  />
                </label>

                <label className="food-check-row">
                  <input
                    type="checkbox"
                    checked={form.is_available}
                    onChange={(e) =>
                      change(
                        'is_available',
                        e.target.checked
                      )
                    }
                  />

                  Available for customers
                </label>
              </div>

              <div className="food-modal-footer">
                <button
                  type="button"
                  className="outline-btn"
                  disabled={saving || uploading}
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving || uploading}
                >
                  <Save size={17} />

                  {saving
                    ? 'Saving...'
                    : uploading
                    ? 'Uploading...'
                    : 'Save Food Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

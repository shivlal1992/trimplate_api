import MenuImage from '../components/MenuImage';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, RefreshCw } from 'lucide-react';
import {
  getAdminSpecialMenus,
  createSpecialMenu,
  updateSpecialMenu,
  deleteSpecialMenu,
  uploadSpecialMenuImage,
  createSpecialMenuMeal,
  updateSpecialMenuMeal,
  deleteSpecialMenuMeal,
} from '../api/api';
import './SpecialMenus.css';
import {
  getMealCategories,
  findMealCategory,
  normalizeMealCategory,
} from './mealCategories.mjs';

// Choose the higher contrast foreground for the configured banner color.
function bannerForeground(color) {
  const hex = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#008747';
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  const luminance = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  return luminance > .179 ? '#111' : '#fff';
}

const newMenu = {
  slug: '',
  name: '',
  heading: '',
  description: '',
  image_url: '',
  banner_color: '#008747',
  sort_order: 0,
  is_active: true,
};

const newMeal = {
  category: 'Breakfast',
  name: '',
  description: '',
  image_url: '',
  sort_order: 0,
};

const toSlug = (value) =>
  String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const errorText = (e) => {
  const errors = e.response?.data?.errors;
  return errors
    ? Object.values(errors).flat().join(' ')
    : e.response?.data?.message || e.message || 'Request failed';
};

export default function SpecialMenus() {
  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editingMenu, setEditingMenu] = useState(null);
  const [menuForm, setMenuForm] = useState(null);
  const [mealContext, setMealContext] = useState(null);
  const [mealForm, setMealForm] = useState(null);
  const [editingMeal, setEditingMeal] = useState(null);
  const [customMealCategory, setCustomMealCategory] = useState(false);
  const mealCategories = getMealCategories(menus, editingMeal?.category);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminSpecialMenus();
      setMenus(res.data?.data || []);
      setError('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const notify = (text) => {
    setMessage(text);
    setError('');
    load();
  };

  function openNewMenu() {
    setMenuForm({ ...newMenu });
    setEditingMenu(null);
    setError('');
    setMessage('');
  }

  function openEditMenu(menu) {
    setEditingMenu(menu);
    setMenuForm({ ...menu });
    setError('');
  }

  function changeMenuName(value) {
    setMenuForm((old) => ({
      ...old,
      name: value,
      ...(!editingMenu && !old.slug
        ? { slug: toSlug(value) }
        : {}),
    }));
  }

  async function upload(event, setter) {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setError('Use JPG, PNG or WebP, maximum 2 MB.');
      return;
    }

    setBusy(true);

    try {
      const res = await uploadSpecialMenuImage(file);
      setter((old) =>
        old
          ? { ...old, image_url: res.data.data.image_url }
          : old
      );
      setError('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveMenu(event) {
    event.preventDefault();
    setError('');

    const payload = {
      slug: toSlug(menuForm.slug || menuForm.name),
      name: menuForm.name.trim(),
      heading: menuForm.heading || '',
      description: menuForm.description || '',
      image_url: menuForm.image_url || '',
      banner_color: menuForm.banner_color || '#008747',
      sort_order: Number(menuForm.sort_order) || 0,
      is_active: Boolean(menuForm.is_active),
    };

    if (!payload.slug) {
      setError('Enter a valid menu name or slug.');
      return;
    }

    if (
      menus.some(
        (menu) =>
          menu.slug === payload.slug &&
          menu.id !== editingMenu?.id
      )
    ) {
      setError('This slug already exists. Use a different slug.');
      return;
    }

    setBusy(true);

    try {
      if (editingMenu) {
        await updateSpecialMenu(editingMenu.id, payload);
      } else {
        await createSpecialMenu(payload);
      }

      setMenuForm(null);
      setEditingMenu(null);
      notify('Menu saved successfully.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeMenu(menu) {
    if (!window.confirm(`Delete ${menu.name} and ALL its meals?`)) {
      return;
    }

    setBusy(true);

    try {
      await deleteSpecialMenu(menu.id);
      notify('Menu deleted.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveMeal(event) {
    event.preventDefault();
    const category = normalizeMealCategory(mealForm.category);

    if (!category || category.length > 100) {
      setError('Enter a meal category between 1 and 100 characters.');
      return;
    }

    const payload = {
      ...mealForm,
      category: findMealCategory(mealCategories, category) || category,
    };
    setBusy(true);
    setError('');

    try {
      if (editingMeal) {
        await updateSpecialMenuMeal(editingMeal.id, payload);
      } else {
        await createSpecialMenuMeal(mealContext.id, payload);
      }

      setMealForm(null);
      setMealContext(null);
      setEditingMeal(null);
      notify('Meal saved successfully.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeMeal(meal) {
    if (!window.confirm(`Delete ${meal.name}?`)) return;

    setBusy(true);

    try {
      await deleteSpecialMenuMeal(meal.id);
      notify('Meal deleted.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="content special-menu-admin">
      <div className="page-heading">
        <div>
          <h1>Special Menu Management</h1>
          <p>Manage home categories, banners and sample meals</p>
        </div>

        <div className="special-actions">
          <button className="outline-btn" onClick={load}>
            <RefreshCw size={16} /> Refresh
          </button>

          <button className="primary-btn" onClick={openNewMenu}>
            <Plus size={16} /> Add Menu
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {message && <div className="success-box">{message}</div>}

      {loading ? (
        <p>Loading menus...</p>
      ) : menus.length === 0 ? (
        <p>No special menus yet. Add your first menu.</p>
      ) : (
        <div className="special-menu-grid">
          {menus.map((menu) => (
            <section className="special-menu-card" key={menu.id}>
              <div
                className="special-banner"
                style={{
                  backgroundColor: menu.banner_color || '#008747',
                  color: bannerForeground(menu.banner_color),
                }}
              >
                <div>
                  <small>{menu.slug}</small>
                  <h2>{menu.name}</h2>
                  <p>{menu.heading}</p>
                </div>

                {menu.image_url && (
                  <MenuImage value={menu.image_url} alt={menu.name} className="special-banner-image" fallbackClassName="special-image-placeholder" />
                )}
              </div>

              <p>{menu.description || 'No description'}</p>

              <p>
                <strong>Status:</strong>{' '}
                {menu.is_active ? 'Visible' : 'Hidden'}
                {' · '}
                <strong>Order:</strong> {menu.sort_order}
              </p>

              <div className="special-actions">
                <button
                  className="outline-btn"
                  disabled={busy}
                  onClick={() => openEditMenu(menu)}
                >
                  <Pencil size={15} /> Edit Menu
                </button>

                <button
                  className="outline-btn"
                  disabled={busy}
                  onClick={() => removeMenu(menu)}
                >
                  <Trash2 size={15} /> Delete
                </button>

                <button
                  className="primary-btn"
                  disabled={busy}
                  onClick={() => {
                    setMealContext(menu);
                    setEditingMeal(null);
                    setCustomMealCategory(false);
                    setMealForm({ ...newMeal });
                    setError('');
                  }}
                >
                  <Plus size={15} /> Add Meal
                </button>
              </div>

              <h3>Sample Meals</h3>

              <div className="special-meals">
                {(menu.meals || []).map((meal) => (
                  <div className="special-meal" key={meal.id}>
                    {meal.image_url ? (
                      <MenuImage value={meal.image_url} alt={meal.name} className="special-meal-image" fallbackClassName="special-image-placeholder" />
                    ) : (
                      <div className="special-image-placeholder">
                        🍽
                      </div>
                    )}

                    <div className="special-meal-text">
                      <strong>
                        {meal.category}: {meal.name}
                      </strong>
                      <span>{meal.description}</span>
                    </div>

                    <button
                      title="Edit meal"
                      disabled={busy}
                      onClick={() => {
                        setMealContext(menu);
                        setEditingMeal(meal);
                        setCustomMealCategory(false);
                        setMealForm({ ...meal });
                        setError('');
                      }}
                    >
                      <Pencil size={16} />
                    </button>

                    <button
                      title="Delete meal"
                      disabled={busy}
                      onClick={() => removeMeal(meal)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}

                {!(menu.meals || []).length && (
                  <p>No meals yet.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {menuForm && (
        <div className="special-overlay">
          <form className="special-dialog" onSubmit={saveMenu}>
            <h2>
              {editingMenu ? 'Edit Special Menu' : 'Add Special Menu'}
            </h2>

            <label>
              Menu Name
              <input
                required
                maxLength={150}
                value={menuForm.name}
                placeholder="e.g. Keto Diet, Office Lunch"
                onChange={(e) => changeMenuName(e.target.value)}
              />
            </label>

            <label>
              Menu Slug (any unique slug)
              <input
                required
                maxLength={80}
                pattern="[a-z0-9-]+"
                title="Use lowercase letters, numbers and hyphens."
                placeholder="e.g. keto-diet"
                value={menuForm.slug}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    slug: toSlug(e.target.value),
                  })
                }
              />
            </label>

            <small>
              You can add any category. Use a unique slug such as
              keto-diet, office-lunch or healthy-snacks.
            </small>

            <label>
              Banner Heading
              <textarea
                rows={2}
                value={menuForm.heading || ''}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    heading: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Description
              <textarea
                rows={2}
                value={menuForm.description || ''}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    description: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Banner Color
              <input
                type="color"
                value={menuForm.banner_color || '#008747'}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    banner_color: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Display Order
              <input
                type="number"
                min="0"
                value={menuForm.sort_order}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    sort_order: Number(e.target.value),
                  })
                }
              />
            </label>

            <label>
              Banner Image <Upload size={15} />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => upload(e, setMenuForm)}
              />
            </label>

            {menuForm.image_url && (
              <div className="special-preview">
                <MenuImage value={menuForm.image_url} alt="Menu preview" className="special-preview-image" fallbackClassName="special-image-placeholder" />
                <button
                  type="button"
                  onClick={() =>
                    setMenuForm({
                      ...menuForm,
                      image_url: '',
                    })
                  }
                >
                  Remove image
                </button>
              </div>
            )}

            <label className="special-check">
              <input
                type="checkbox"
                checked={Boolean(menuForm.is_active)}
                onChange={(e) =>
                  setMenuForm({
                    ...menuForm,
                    is_active: e.target.checked,
                  })
                }
              />
              Visible in app
            </label>

            <div className="special-actions">
              <button
                type="button"
                className="outline-btn"
                disabled={busy}
                onClick={() => setMenuForm(null)}
              >
                Cancel
              </button>

              <button className="primary-btn" disabled={busy}>
                {busy ? 'Saving...' : 'Save Menu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {mealForm && (
        <div className="special-overlay">
          <form className="special-dialog" onSubmit={saveMeal}>
            <h2>
              {editingMeal ? 'Edit Meal' : 'Add Meal'}
              {' — '}
              {mealContext?.name}
            </h2>

            {error && <div className="error-box" role="alert">{error}</div>}

            <label>
              Meal Category
              <select
                className="special-category-select"
                required
                value={
                  customMealCategory
                    ? 'custom'
                    : `category:${findMealCategory(mealCategories, mealForm.category)}`
                }
                onChange={(e) => {
                  const value = e.target.value;
                  const custom = value === 'custom';
                  setCustomMealCategory(custom);
                  setMealForm((old) => ({
                    ...old,
                    category: custom ? '' : value.slice('category:'.length),
                  }));
                }}
              >
                {mealCategories.map((value) => (
                  <option key={value.toLowerCase()} value={`category:${value}`}>
                    {value}
                  </option>
                ))}
                <option value="custom">+ Add custom category</option>
              </select>
            </label>

            {customMealCategory && (
              <label>
                Custom Category Name
                <input
                  required
                  autoFocus
                  maxLength={100}
                  pattern={'.*\\S.*'}
                  title="Enter a non-empty category name."
                  placeholder="e.g. Afternoon Tea"
                  value={mealForm.category}
                  onChange={(e) =>
                    setMealForm((old) => ({
                      ...old,
                      category: e.target.value,
                    }))
                  }
                />
              </label>
            )}

            <small className="special-category-hint">
              Choose a category or add your own. You can add several meals under the same category.
            </small>

            <label>
              Meal Name
              <input
                required
                value={mealForm.name}
                onChange={(e) =>
                  setMealForm({
                    ...mealForm,
                    name: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Description
              <textarea
                rows={3}
                value={mealForm.description || ''}
                onChange={(e) =>
                  setMealForm({
                    ...mealForm,
                    description: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Display Order
              <input
                type="number"
                min="0"
                value={mealForm.sort_order}
                onChange={(e) =>
                  setMealForm({
                    ...mealForm,
                    sort_order: Number(e.target.value),
                  })
                }
              />
            </label>

            <label>
              Meal Image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => upload(e, setMealForm)}
              />
            </label>

            {mealForm.image_url && (
              <div className="special-preview">
                <MenuImage value={mealForm.image_url} alt="Meal preview" className="special-preview-image" fallbackClassName="special-image-placeholder" />
                <button
                  type="button"
                  onClick={() =>
                    setMealForm({
                      ...mealForm,
                      image_url: '',
                    })
                  }
                >
                  Remove image
                </button>
              </div>
            )}

            <div className="special-actions">
              <button
                type="button"
                className="outline-btn"
                disabled={busy}
                onClick={() => setMealForm(null)}
              >
                Cancel
              </button>

              <button className="primary-btn" disabled={busy}>
                {busy ? 'Saving...' : 'Save Meal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

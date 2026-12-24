export const DEFAULT_MEAL_CATEGORIES = Object.freeze([
  'Breakfast',
  'Brunch',
  'Lunch',
  'Evening Bites',
  'Snacks',
  'Dinner',
  'Beverages',
  'Other',
]);

export function normalizeMealCategory(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Categories already used in any special menu can be reused in the next one.
export function getMealCategories(menus = [], editingCategory = '') {
  const categories = new Map();
  const add = (value) => {
    const label = normalizeMealCategory(value);
    if (!label || label.length > 100) return;
    const key = label.toLowerCase();
    if (!categories.has(key)) categories.set(key, label);
  };
  DEFAULT_MEAL_CATEGORIES.forEach(add);
  for (const menu of menus || []) {
    for (const meal of menu.meals || []) add(meal.category);
  }
  add(editingCategory);
  return [...categories.values()];
}

export function findMealCategory(categories, category) {
  const key = normalizeMealCategory(category).toLowerCase();
  return categories.find((label) => label.toLowerCase() === key) || '';
}

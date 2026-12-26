// Select values match the strings already stored in food_items.
const clean = value => typeof value === 'string' ? value.trim() : '';
const keyOf = value => clean(value).toLowerCase();

export const DEFAULT_MENU_TYPES = Object.freeze([
  {value:'all',label:'All Menu'}, {value:'diet',label:'Diet'},
  {value:'gym',label:'Gym'}, {value:'sugar_control',label:'Sugar Control'},
  {value:'tiffin',label:'Tiffin'},
]);

export function rowsFrom(response) {
  const payload = response?.data?.data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  throw new Error('Unexpected list response.');
}

export function categoryOptions(saved, used, defaults, current = '') {
  const options = new Map();
  const add = (name, group) => {
    const value = clean(name);
    if (value && !options.has(keyOf(value))) options.set(keyOf(value), {value,label:value,group});
  };
  for (const row of saved) add(typeof row === 'string' ? row : row?.name, 'Saved categories');
  for (const value of used) add(value, 'Existing food categories');
  for (const value of defaults) add(value, 'Suggested categories');
  // Never silently change the category of an existing item during editing.
  const legacy = clean(current);
  const result = [...options.values()];
  if (legacy && !result.some(row => row.value === legacy)) {
    result.unshift({value:legacy,label:legacy,group:'Current selection'});
  }
  return result;
}

export function menuSlug(name) {
  return clean(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g,'').slice(0,80).replace(/-+$/,'');
}

export function menuOptions(menus, used, current = '') {
  const options = new Map();
  const add = (value, label, group) => {
    value = clean(value);
    if (value && !options.has(keyOf(value))) options.set(keyOf(value), {value,label:clean(label) || value,group});
  };
  for (const menu of menus) add(menu?.slug, menu?.name, 'Saved special menus');
  for (const {value,label} of DEFAULT_MENU_TYPES) add(value,label,'Standard menu types');
  for (const value of used) add(value,value,'Existing food menu types');
  const result = [...options.values()];
  const legacy = clean(current);
  if (legacy && !result.some(row => row.value === legacy)) result.unshift({value:legacy,label:legacy,group:'Current selection'});
  return result;
}

export function findCategory(saved, name) {
  return saved.find(row => keyOf(typeof row === 'string' ? row : row?.name) === keyOf(name));
}

export function findMenu(menus, name, slug) {
  return menus.find(row => keyOf(row?.slug) === keyOf(slug) || keyOf(row?.name) === keyOf(name));
}

export const upsertOption = (list, record, field) =>
  [...list.filter(row => keyOf(row?.[field]) !== keyOf(record?.[field])), record];

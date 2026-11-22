// Append these named exports to your existing src/api/api.js (which defines `api`).
export const getAdminSpecialMenus = () => api.get('/admin/special-menus');
export const createSpecialMenu = (data) => api.post('/admin/special-menus', data);
export const updateSpecialMenu = (id, data) => api.put(`/admin/special-menus/${id}`, data);
export const deleteSpecialMenu = (id) => api.delete(`/admin/special-menus/${id}`);
export const uploadSpecialMenuImage = (file) => {
  const formData = new FormData();
  formData.append('image', file);
  return api.post('/admin/special-menus/upload-image', formData);
};
export const getSpecialMenuMeals = (id) => api.get(`/admin/special-menus/${id}/meals`);
export const createSpecialMenuMeal = (id, data) => api.post(`/admin/special-menus/${id}/meals`, data);
export const updateSpecialMenuMeal = (id, data) => api.put(`/admin/meals/${id}`, data);
export const deleteSpecialMenuMeal = (id) => api.delete(`/admin/meals/${id}`);

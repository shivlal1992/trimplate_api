
import axios from 'axios';

// ==========================================
// AXIOS CONFIGURATION
// ==========================================

const api = axios.create({
  baseURL: '/api',
  headers: {
    Accept: 'application/json',
  },
});

// ==========================================
// AUTHENTICATION TOKEN
// ==========================================

api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('admin_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ==========================================
// ADMIN AUTHENTICATION
// ==========================================

export const adminLogin = (email, password) =>
  api.post('/admin/login', {
    email,
    password,
  });

export const adminLogout = () =>
  api.post('/admin/logout');

// ==========================================
// ORDERS MANAGEMENT
// ==========================================

export const getOrders = (params = {}) =>
  api.get('/admin/orders', {
    params,
  });

export const getOrder = (id) =>
  api.get(`/admin/orders/${id}`);

export const updateOrderStatus = (id, status) =>
  api.patch(`/admin/orders/${id}/status`, {
    status,
  });

// ==========================================
// DASHBOARD STATISTICS
// ==========================================

export const getDashboardStatistics = () =>
  api.get('/admin/dashboard/statistics');

// ==========================================
// CUSTOMERS MANAGEMENT
// ==========================================

export const getCustomers = (params = {}) =>
  api.get('/admin/customers', {
    params,
  });

export const getCustomer = (id) =>
  api.get(`/admin/customers/${id}`);

// ==========================================
// FOOD ITEMS MANAGEMENT
// ==========================================

export const getAdminFoodItems = (params = {}) =>
  api.get('/admin/food-items', {
    params,
  });

export const getFoodCategories = () =>
  api.get('/admin/food-categories');

export const createFoodItem = (data) =>
  api.post('/admin/food-items', data);

export const updateFoodItem = (id, data) =>
  api.put(`/admin/food-items/${id}`, data);

export const deleteFoodItem = (id) =>
  api.delete(`/admin/food-items/${id}`);

export const updateFoodAvailability = (
  id,
  isAvailable
) =>
  api.patch(
    `/admin/food-items/${id}/availability`,
    {
      is_available: isAvailable,
    }
  );

// ==========================================
// FOOD IMAGE UPLOAD
// ==========================================

export const uploadFoodImage = (file) => {
  const formData = new FormData();

  formData.append('image', file);

  return api.post(
    '/admin/food-items/upload-image',
    formData
  );
};

// ==========================================
// FOOD CATEGORIES MANAGEMENT
// ==========================================

export const getAdminCategories = () =>
  api.get('/admin/categories');

export const createAdminCategory = (data) =>
  api.post('/admin/categories', data);

export const updateAdminCategory = (id, data) =>
  api.put(`/admin/categories/${id}`, data);

export const deleteAdminCategory = (id) =>
  api.delete(`/admin/categories/${id}`);

// ==========================================
// DELIVERY PARTNERS MANAGEMENT
// ==========================================

// Get all delivery partners
export const getDeliveryPartners = (params = {}) =>
  api.get('/admin/delivery-partners', {
    params,
  });

// Get single delivery partner
export const getDeliveryPartner = (id) =>
  api.get(`/admin/delivery-partners/${id}`);

// Create delivery partner
export const createDeliveryPartner = (data) =>
  api.post('/admin/delivery-partners', data);

// Update delivery partner
export const updateDeliveryPartner = (id, data) =>
  api.put(`/admin/delivery-partners/${id}`, data);

// Delete delivery partner
export const deleteDeliveryPartner = (id) =>
  api.delete(`/admin/delivery-partners/${id}`);

// ==========================================
// ASSIGN DELIVERY PARTNER TO ORDER
// ==========================================

export const assignDeliveryPartner = (
  orderId,
  deliveryPartnerId
) =>
  api.patch(
    `/admin/orders/${orderId}/assign-delivery`,
    {
      delivery_partner_id: Number(deliveryPartnerId),
    }
  );

// ==========================================
// SUBSCRIPTION MANAGEMENT
// ==========================================

// Get all customer subscriptions
export const getAdminSubscriptions = (params = {}) =>
  api.get('/admin/subscriptions', {
    params,
  });

// Get subscription statistics
export const getSubscriptionStatistics = () =>
  api.get('/admin/subscriptions/statistics');

// Update subscription status
export const updateSubscriptionStatus = (
  subscriptionId,
  status
) =>
  api.patch(
    `/admin/subscriptions/${subscriptionId}/status`,
    {
      status,
    }
  );


export const getAdminSubscriptionPlans = () =>
  api.get('/admin/subscription-plans');

export const createSubscriptionPlan = (data) =>
  api.post('/admin/subscription-plans', data);

export const updateSubscriptionPlan = (id, data) =>
  api.put(`/admin/subscription-plans/${id}`, data);

export const updateSubscriptionPlanStatus = (id, isActive) =>
  api.patch(`/admin/subscription-plans/${id}/status`, {
    is_active: isActive,
  });

export const deleteSubscriptionPlan = (id) =>
  api.delete(`/admin/subscription-plans/${id}`);


export const getSubscriptionDeliveries = (params = {}) =>
  api.get('/admin/subscription-deliveries', { params });

export const generateSubscriptionDeliveries = (subscriptionId) =>
  api.post(
    `/admin/subscriptions/${subscriptionId}/generate-deliveries`
  );

export const updateSubscriptionDelivery = (id, data) =>
  api.patch(`/admin/subscription-deliveries/${id}`, data);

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




// ==========================================
// DEFAULT AXIOS INSTANCE
// ==========================================

export default api;

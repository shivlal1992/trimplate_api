export const subscriptionStatuses = ['pending', 'active', 'completed', 'cancelled'];
export const closedSubscription = (status) => ['completed', 'expired', 'cancelled', 'canceled'].includes(status);
export const assignableDelivery = (subscriptionStatus, deliveryStatus) =>
  subscriptionStatus === 'active' && ['pending', 'assigned', 'preparing'].includes(deliveryStatus);

export const isTrue = (value) => value === true || value === 1 || value === '1';
export const onlinePartner = (partner) => isTrue(partner?.is_active) && isTrue(partner?.is_available);

export const statusText = (value) => String(value || 'Unknown').replaceAll('_', ' ');
export const dateText = (value) => {
  if (!value) return '—';
  const raw = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? raw.split('-').reverse().join('-') : raw;
};
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const money = (value) => value !== null && value !== undefined && value !== '' &&
  Number.isFinite(Number(value)) ? rupees.format(Number(value)) : '—';

export const bookedName = (item) => item.customer_name || item.user?.name || '—';
export const bookedPhone = (item) => item.delivery_phone || item.phone || item.customer_phone || item.user?.phone || '—';

export function records(response) {
  const data = response?.data?.data;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  throw new Error('Unexpected server response.');
}

export function errorText(err, fallback) {
  if (Number(err?.response?.status) >= 500 || !err?.response) return fallback;
  const data = err.response.data;
  if (data && typeof data === 'object') {
    const validation = Object.values(data.errors || {}).flat().find(v => typeof v === 'string' && v.trim());
    if (validation) return validation;
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
  }
  return fallback;
}

import api from './api';

export const getAdminDeliveryLocations = (
  params = {},
  signal
) => {
  return api.get('/admin/delivery-locations', {
    params,
    signal,
  });
};

export const getAdminDeliveryLocation = (
  deliveryPartnerId,
  signal
) => {
  return api.get(
    `/admin/delivery-locations/${deliveryPartnerId}`,
    { signal }
  );
};
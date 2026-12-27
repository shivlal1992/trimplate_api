// All existing React Router destinations. Keep customer-facing and courier
// operations separate; detail routes stay highlighted under their parent link.
export const adminNavigation = [
  {
    id: 'customer',
    label: 'Customer App & Website',
    icon: 'Smartphone',
    items: [
      { to: '/', label: 'Orders Dashboard', icon: 'LayoutDashboard', aliases: ['/orders'] },
      { to: '/home-promotions', label: 'Home Promotions', icon: 'Sparkles' },
      { to: '/customers', label: 'Customers', icon: 'Users' },
      { to: '/food-items', label: 'Food Items', icon: 'UtensilsCrossed' },
      { to: '/categories', label: 'Categories', icon: 'Tags' },
      { to: '/special-menus', label: 'Special Menus', icon: 'Sparkles' },
      { to: '/subscriptions', label: 'Subscription Management', icon: 'CalendarCheck' },
      { to: '/subscription-plans', label: 'Subscription Plans', icon: 'CalendarRange' },
      { to: '/delivery-settings', label: 'Delivery Charge Settings', icon: 'Truck' },
    ],
  },
  {
    id: 'delivery',
    label: 'Delivery Partner App',
    icon: 'Truck',
    items: [
      { to: '/delivery-partners', label: 'Delivery Management', icon: 'Truck' },
      { to: '/live-delivery-tracking', label: 'Live Delivery Tracking', icon: 'MapPin' },
      { to: '/subscription-deliveries', label: 'Subscription Deliveries', icon: 'CalendarClock' },
      { to: '/cash-settlement', label: 'Cash Settlement', icon: 'Wallet' },
      { to: '/delivery-earnings', label: 'Delivery Earnings', icon: 'IndianRupee' },
      { to: '/delivery-performance', label: 'Delivery Performance', icon: 'BarChart3' },
      { to: '/delivery-payouts', label: 'Delivery Payouts', icon: 'Receipt' },
      { to: '/delivery-notifications', label: 'Delivery Notifications', icon: 'Bell' },
      { to: '/delivery-support', label: 'Delivery Support', icon: 'Headphones' },
    ],
  },
];

export function activeAdminPage(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  for (const group of adminNavigation) {
    for (const item of group.items) {
      const matches = [item.to, ...(item.aliases || [])].some(
        (base) => base === path || (base !== '/' && path.startsWith(base + '/')),
      );
      if (matches) {
        const detailLabel = path.startsWith('/orders/')
          ? 'Order Details'
          : path.startsWith('/customers/')
            ? 'Customer Details'
            : path.startsWith('/subscriptions/')
              ? 'Subscription Details'
              : item.label;
        return { group, item, label: detailLabel };
      }
    }
  }
  return { group: adminNavigation[0], item: null, label: 'Administration' };
}

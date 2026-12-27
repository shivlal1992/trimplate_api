import DeliverySettings from './pages/DeliverySettings';
import HomePromotions from './pages/HomePromotions';
import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import Login from './pages/Login';
import AdminLayout from './components/AdminLayout';
import Dashboard from './pages/Dashboard';
import OrderDetails from './pages/OrderDetails';
import Customers from './pages/Customers';
import CustomerDetails from './pages/CustomerDetails';
import FoodItems from './pages/FoodItems';
import Categories from './pages/Categories';
import Subscriptions from './pages/Subscriptions';
import SubscriptionDetails from './pages/SubscriptionDetails';
import SubscriptionPlans from './pages/SubscriptionPlans';
import DeliveryPartners from './pages/DeliveryPartners';
import SubscriptionDeliveries from './pages/SubscriptionDeliveries';
import SpecialMenus from './pages/SpecialMenus';
import CashSettlement from './pages/CashSettlement';
import DeliveryEarnings from './pages/DeliveryEarnings';
import DeliveryPerformance from './pages/DeliveryPerformance';
import DeliveryPayouts from './pages/DeliveryPayouts';
import DeliveryNotifications from './pages/DeliveryNotifications';
import DeliverySupport from './pages/DeliverySupport';
import LiveDeliveryTracking from './pages/LiveDeliveryTracking';

function ProtectedRoute({ children }) {
  return sessionStorage.getItem('admin_token')
    ? children
    : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>

      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >

        <Route index element={<Dashboard />} />
        <Route path="home-promotions" element={<HomePromotions />} />

        <Route
          path="orders/:id"
          element={<OrderDetails />}
        />

        <Route
          path="customers"
          element={<Customers />}
        />

        <Route
          path="customers/:id"
          element={<CustomerDetails />}
        />

        <Route
          path="food-items"
          element={<FoodItems />}
        />

        <Route
          path="categories"
          element={<Categories />}
        />

        <Route
          path="subscriptions"
          element={<Subscriptions />}
        />
        <Route path="subscriptions/:id" element={<SubscriptionDetails />} />

        <Route
          path="subscription-plans"
          element={<SubscriptionPlans />}
        />
        <Route path="delivery-settings" element={<DeliverySettings />} />

        <Route
          path="delivery-partners"
          element={<DeliveryPartners />}
        />

        <Route
          path="live-delivery-tracking"
          element={<LiveDeliveryTracking />}
        />

        <Route
          path="subscription-deliveries"
          element={<SubscriptionDeliveries />}
        />

        <Route
          path="special-menus"
          element={<SpecialMenus />}
        />

        <Route
          path="cash-settlement"
          element={<CashSettlement />}
        />

        <Route
          path="delivery-earnings"
          element={<DeliveryEarnings />}
        />

        <Route
          path="delivery-performance"
          element={<DeliveryPerformance />}
        />

        <Route
          path="delivery-payouts"
          element={<DeliveryPayouts />}
        />

        <Route
          path="delivery-notifications"
          element={<DeliveryNotifications />}
        />

        <Route
          path="delivery-support"
          element={<DeliverySupport />}
        />

      </Route>

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  );
}
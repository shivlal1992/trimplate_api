
import {
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import OrderDetails from './pages/OrderDetails';

import AdminLayout from './components/AdminLayout';

import Customers from './pages/Customers';
import CustomerDetails from './pages/CustomerDetails';

import FoodItems from './pages/FoodItems';
import Categories from './pages/Categories';

import DeliveryPartners from './pages/DeliveryPartners';

// Subscription Management
import Subscriptions from './pages/Subscriptions';
import SubscriptionPlans from './pages/SubscriptionPlans';
import SubscriptionDeliveries from './pages/SubscriptionDeliveries';
import SpecialMenus from './pages/SpecialMenus';

// ==========================================
// PROTECTED ADMIN ROUTE
// ==========================================

function ProtectedRoute({ children }) {
  const token = sessionStorage.getItem('admin_token');

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

// ==========================================
// MAIN APP ROUTES
// ==========================================

export default function App() {
  return (
    <Routes>

      {/* ===================================
          PUBLIC LOGIN
      =================================== */}

      <Route
        path="/login"
        element={<Login />}
      />

      {/* ===================================
          PROTECTED ADMIN PANEL
      =================================== */}

      <Route
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >

        {/* ORDERS DASHBOARD */}

        <Route
          index
          element={<Dashboard />}
        />

        {/* ORDER DETAILS */}

        <Route
          path="orders/:id"
          element={<OrderDetails />}
        />

        {/* CUSTOMERS */}

        <Route
          path="customers"
          element={<Customers />}
        />

        <Route
          path="customers/:id"
          element={<CustomerDetails />}
        />

        {/* FOOD ITEMS */}

        <Route
          path="food-items"
          element={<FoodItems />}
        />

        {/* CATEGORIES */}

        <Route
          path="categories"
          element={<Categories />}
        />

        {/* SUBSCRIPTION MANAGEMENT */}

        <Route
          path="subscriptions"
          element={<Subscriptions />}
        />

        {/* SUBSCRIPTION PLANS */}

        <Route
          path="subscription-plans"
          element={<SubscriptionPlans />}
        />

        {/* DELIVERY MANAGEMENT */}

        <Route
          path="delivery-partners"
          element={<DeliveryPartners />}
        />

        {/* SUBSCRIPTION DELIVERIES */}

        <Route
          path="subscription-deliveries"
          element={<SubscriptionDeliveries />}
        />

        <Route path="special-menus" element={<SpecialMenus />} />

      </Route>
      

      {/* ===================================
          UNKNOWN ROUTES
      =================================== */}

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  );
}

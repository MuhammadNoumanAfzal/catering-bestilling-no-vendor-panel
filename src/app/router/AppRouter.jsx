import IdentityVerificationReturnPage from '../../features/auth/pages/IdentityVerificationReturnPage';
import OffersPage from '../../features/offers/OffersPage';
import AgreementProvider from '../../features/agreements/AgreementProvider';
import VendorAgreementPage from '../../features/agreements/VendorAgreementPage';
import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";
import VendorPageLoadingState from "../../components/shared/VendorPageLoadingState";
import AppLayout from "../layouts/AppLayout";
import ForgotPasswordPage from "../../features/auth/pages/ForgotPasswordPage";
import LoginPage from "../../features/auth/pages/LoginPage";
import NewPasswordPage from "../../features/auth/pages/NewPasswordPage";
import ProtectedRoute from "../../features/auth/components/ProtectedRoute";
import RegisterPage from "../../features/auth/pages/RegisterPage";
import VerificationPage from "../../features/auth/pages/VerificationPage";
import DashboardPage from "../../features/dashboard/pages/DashboardPage";
import DeliveryPage from "../../features/delivery/pages/DeliveryPage";
import FinancePage from "../../features/finance/pages/FinancePage";
import NotificationsPage from "../../features/notifications/pages/NotificationsPage";
import OrderDetailPage from "../../features/order/pages/OrderDetailPage";
import OrderItemsPage from "../../features/order/pages/OrderItemsPage";
import OrderAdjustmentPage from "../../features/order/pages/OrderAdjustmentPage";
import OrdersPage from "../../features/order/pages/OrdersPage";
import ReviewsPage from "../../features/reviews/pages/ReviewsPage";
import SettingsPage from "../../features/settings/pages/SettingsPage";
import SupportResponsesPage from "../../features/support/pages/SupportResponsesPage";
import MenuPage from "../../features/menu/pages/MenuPage";
import CreateAddOnPage from "../../features/menu/pages/CreateAddOnPage";
import CreateMenuPage from "../../features/menu/pages/CreateMenuPage";

const SupportCenterPage = lazy(() => import("../../features/support/pages/SupportCenterPage"));

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/auth/login" element={<LoginPage />} />
      <Route path="/auth/register" element={<RegisterPage />} />
      <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/verification" element={<VerificationPage />} />
      <Route path="/auth/new-password" element={<NewPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AgreementProvider />}>
        <Route path="/" element={<AppLayout />}>
          <Route path="agreement" element={<VendorAgreementPage />} />
          <Route path="identity-verification" element={<IdentityVerificationReturnPage />} />
          <Route path="agreement/sign" element={<Navigate to="/agreement" replace />} />
          <Route path="home" element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="orders" element={<OrdersPage />} /><Route path="offers" element={<OffersPage />} /><Route path="offers/:requestId/:menuSlug?" element={<OffersPage />} />
          <Route path="orders/:orderId" element={<OrderDetailPage />} />
          <Route path="orders/:orderId/items" element={<OrderItemsPage />} />
          <Route path="orders/:orderId/adjust" element={<OrderAdjustmentPage />} />
          <Route
            path="orders/:orderId/accepted"
            element={<Navigate to="..?stage=accepted" relative="path" replace />}
          />
          <Route path="menu" element={<MenuPage />} />
          <Route path="menu/add-ons/create" element={<CreateAddOnPage />} />
          <Route path="menu/create" element={<CreateMenuPage />} />
          <Route path="delivery" element={<DeliveryPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="support" element={
            <Suspense fallback={<VendorPageLoadingState variant="form" />}>
              <SupportCenterPage />
            </Suspense>
          } />
          <Route path="support/responses" element={<SupportResponsesPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        </Route>
      </Route>
    </Routes>
  );
}

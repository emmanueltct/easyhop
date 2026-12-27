import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";
import CartDrawer from "@/components/cart/CartDrawer";
import EngagementPrompt from "@/components/layout/EngagementPrompt";
import ScrollToTop from "@/components/layout/ScrollToTop";
import SupportChatWidget from "@/components/support/SupportChatWidget";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import RoleRedirect from "@/components/auth/RoleRedirect";
import Index from "./pages/Index";
import Markets from "./pages/Markets";
import MarketDetail from "./pages/MarketDetail";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import AdminDashboard from "./pages/AdminDashboard";
import SellerDashboard from "./pages/SellerDashboard";
import AgentDashboard from "./pages/AgentDashboard";
import DriverDashboard from "./pages/DriverDashboard";
import OrderSupportDashboard from "./pages/OrderSupportDashboard";
import DriverLogin from "./pages/DriverLogin";
import MyOrders from "./pages/MyOrders";
import Wishlist from "./pages/Wishlist";
import ProfilePage from "./pages/ProfilePage";
import CMSPage from "./pages/CMSPage";
import ContactSupport from "./pages/ContactSupport";
import WalletPage from "./pages/WalletPage";
import NotFound from "./pages/NotFound";
import FcmInit from "./components/layout/FcmInit";
import OfflineBanner from "./components/layout/OfflineBanner";

import RequirePhone from "./components/auth/RequirePhone";
import MobileNav from "./components/layout/MobileNav";
import { VillageCartProvider } from "@/contexts/VillageCartContext";
import VillageHome from "./pages/village/VillageHome";
import VillageVendors from "./pages/village/VillageVendors";
import VillageVendorShop from "./pages/village/VillageVendorShop";
import VillageCheckout from "./pages/village/VillageCheckout";
import VillageMyOrders from "./pages/village/VillageMyOrders";
import VillageMyReports from "./pages/village/VillageMyReports";
import VillageTrack from "./pages/village/VillageTrack";
import VillageVendorLogin from "./pages/village/VillageVendorLogin";
import VillageVendorChangePassword from "./pages/village/VillageVendorChangePassword";
import VillageVendorDashboard from "./pages/village/VillageVendorDashboard";
import VillageVendorOrders from "./pages/village/VillageVendorOrders";
import VillageVendorProductsPage from "./pages/village/VillageVendorProducts";
// VillageVendorSettings removed — admin manages pricing now
import VillageVendorReports from "./pages/village/VillageVendorReports";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <OfflineBanner />

      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <CartProvider>
          <VillageCartProvider>
          <CartDrawer />
          <EngagementPrompt />
          <ScrollToTop />
          <FcmInit />
          <RequirePhone />
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Index />} />
            <Route path="/markets" element={<Markets />} />
            <Route path="/markets/:id" element={<MarketDetail />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/:id" element={<ProductDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/driver-login" element={<DriverLogin />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/page/:slug" element={<CMSPage />} />
            <Route path="/contact" element={<ContactSupport />} />

            {/* Role-based redirect after login */}
            <Route path="/dashboard" element={<ProtectedRoute><RoleRedirect /></ProtectedRoute>} />

            {/* Role-specific dashboards */}
            <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/seller" element={<ProtectedRoute allowedRoles={["seller"]}><SellerDashboard /></ProtectedRoute>} />
            <Route path="/agent" element={<ProtectedRoute allowedRoles={["agent"]}><AgentDashboard /></ProtectedRoute>} />
            <Route path="/driver" element={<ProtectedRoute allowedRoles={["driver"]}><DriverDashboard /></ProtectedRoute>} />
            <Route path="/order-support" element={<ProtectedRoute allowedRoles={["order_support","admin"]}><OrderSupportDashboard /></ProtectedRoute>} />
            <Route path="/my-orders" element={<ProtectedRoute><MyOrders /></ProtectedRoute>} />
            <Route path="/wallet" element={<ProtectedRoute><WalletPage /></ProtectedRoute>} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

            {/* Village Shopping module */}
            <Route path="/village" element={<VillageHome />} />
            <Route path="/village/vendors" element={<VillageVendors />} />
            <Route path="/village/vendors/:id" element={<VillageVendorShop />} />
            <Route path="/village/checkout" element={<VillageCheckout />} />
            <Route path="/village/track" element={<VillageTrack />} />
            <Route path="/village/vendor/login" element={<VillageVendorLogin />} />
            <Route path="/village/vendor/change-password" element={<ProtectedRoute><VillageVendorChangePassword /></ProtectedRoute>} />
            <Route path="/village/vendor" element={<ProtectedRoute><VillageVendorDashboard /></ProtectedRoute>} />
            <Route path="/village/vendor/orders" element={<ProtectedRoute><VillageVendorOrders /></ProtectedRoute>} />
            <Route path="/village/vendor/products" element={<ProtectedRoute><VillageVendorProductsPage /></ProtectedRoute>} />
            {/* Vendor settings route removed — admins manage pricing */}
            <Route path="/village/vendor/reports" element={<ProtectedRoute><VillageVendorReports /></ProtectedRoute>} />
            <Route path="/village/my-orders" element={<ProtectedRoute><VillageMyOrders /></ProtectedRoute>} />
            <Route path="/village/my-reports" element={<ProtectedRoute><VillageMyReports /></ProtectedRoute>} />


            <Route path="*" element={<NotFound />} />
          </Routes>
          <MobileNav />
          <SupportChatWidget />
          </VillageCartProvider>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

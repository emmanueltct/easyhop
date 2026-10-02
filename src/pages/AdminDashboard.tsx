import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Shield, Users, ShoppingCart, ClipboardList, Store, BarChart3, Package, UserCheck, Tag, DollarSign, RotateCcw, FolderTree, FileText, LayoutGrid, PieChart, Percent, Receipt, Bell, Wallet, Home, Clock, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import AdminUserManagement from "@/components/admin/AdminUserManagement";
import AdminCartManagement from "@/components/admin/AdminCartManagement";
import AdminActivityLogs from "@/components/admin/AdminActivityLogs";
import AdminOrderManagement from "@/components/admin/AdminOrderManagement";
import AdminMarketManagement from "@/components/admin/AdminMarketManagement";
import AdminProductManagement from "@/components/admin/AdminProductManagement";
import AdminFeeConfiguration from "@/components/admin/AdminFeeConfiguration";
import AdminOrderFees from "@/components/admin/AdminOrderFees";
import AdminDiscountManagement from "@/components/admin/AdminDiscountManagement";
import AdminCommissionReports from "@/components/admin/AdminCommissionReports";
import AdminRefundManagement from "@/components/admin/AdminRefundManagement";
import AdminCategoryManagement from "@/components/admin/AdminCategoryManagement";
import AdminOrderAnalysis from "@/components/admin/AdminOrderAnalysis";
import AdminCMSPages from "@/components/admin/AdminCMSPages";
import AdminDynamicSections from "@/components/admin/AdminDynamicSections";
import AdminShopSettings from "@/components/admin/AdminShopSettings";
import AdminPaymentSettings from "@/components/admin/AdminPaymentSettings";
import EarningsChart from "@/components/dashboard/EarningsChart";
import TransactionsReport from "@/components/reports/TransactionsReport";
import AdminNotificationsManagement from "@/components/admin/AdminNotificationsManagement";
import AdminWalletManagement from "@/components/admin/AdminWalletManagement";
import VillageAdminPanel from "@/components/admin/village/VillageAdminPanel";
import AdminSupportChat from "@/components/admin/AdminSupportChat";
import AdminPromotions from "@/components/admin/AdminPromotions";

type Tab = "users" | "carts" | "orders" | "markets" | "products" | "fees" | "discounts" | "analytics" | "refunds" | "categories" | "order_analysis" | "transactions" | "cms" | "dynamic_sections" | "shop_settings" | "logs" | "commission_reports" | "notifications" | "wallets" | "village" | "support_chat" | "promotions";

const AdminDashboard = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("users");
  const [stats, setStats] = useState({ users: 0, active: 0, carts: 0, sellers: 0, admins: 0, blacklisted: 0, logs: 0, orders: 0, markets: 0, products: 0 });
  const [allOrders, setAllOrders] = useState<any[]>([]);
  useEffect(() => {
    const fetchStats = async () => {
      const [{ data: profiles }, { data: roles }, { data: carts }, { data: logs }, { data: orders }, { data: mkts }, { data: prods }] = await Promise.all([
        supabase.from("profiles").select("status"),
        supabase.from("user_roles").select("role"),
        supabase.from("carts").select("id"),
        supabase.from("admin_activity_logs").select("id"),
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("markets").select("id"),
        supabase.from("products").select("id"),
      ]);
      setAllOrders(orders || []);
      setStats({
        users: profiles?.length || 0,
        active: profiles?.filter((p: any) => p.status === "active").length || 0,
        carts: carts?.length || 0,
        sellers: roles?.filter((r: any) => r.role === "seller").length || 0,
        admins: roles?.filter((r: any) => r.role === "admin").length || 0,
        blacklisted: profiles?.filter((p: any) => p.status === "blacklisted").length || 0,
        logs: logs?.length || 0,
        orders: orders?.length || 0,
        markets: mkts?.length || 0,
        products: prods?.length || 0,
      });
    };
    fetchStats();
  }, [tab]);

  const statCards = [
    { label: "Total Users", value: stats.users, icon: Users, color: "text-primary" },
    { label: "Active Users", value: stats.active, icon: UserCheck, color: "text-primary" },
    { label: "Markets", value: stats.markets, icon: Store, color: "text-accent-foreground" },
    { label: "Products", value: stats.products, icon: Package, color: "text-primary" },
    { label: "Orders", value: stats.orders, icon: ShoppingCart, color: "text-primary" },
    { label: "Blacklisted", value: stats.blacklisted, icon: BarChart3, color: "text-destructive" },
  ];

  const tabs: { key: Tab; label: string; icon: typeof Users }[] = [
    { key: "users", label: "Users", icon: Users },
    { key: "markets", label: "Markets", icon: Store },
    { key: "products", label: "Products", icon: Package },
    { key: "categories", label: "Categories", icon: FolderTree },
    { key: "discounts", label: "Discounts", icon: Tag },
    { key: "fees", label: "Fees & Rules", icon: DollarSign },
    { key: "commission_reports", label: "Commission Reports", icon: Percent },
    { key: "order_analysis", label: "Order Analysis", icon: PieChart },
    { key: "transactions", label: "Transactions", icon: Receipt },
    { key: "analytics", label: "Analytics", icon: BarChart3 },
    { key: "carts", label: "Carts", icon: ShoppingCart },
    { key: "orders", label: "Orders", icon: ClipboardList },
    { key: "refunds", label: "Refunds", icon: RotateCcw },
    { key: "cms", label: "CMS Pages", icon: FileText },
    { key: "dynamic_sections", label: "Sections", icon: LayoutGrid },
    { key: "promotions", label: "Promotions", icon: Sparkles },
    { key: "shop_settings", label: "Shop Hours", icon: Clock },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "wallets", label: "Wallets", icon: Wallet },
    { key: "support_chat", label: "Support Chat", icon: MessageCircle },
    { key: "village", label: "Village Shop", icon: Home },
    { key: "logs", label: "Activity Logs", icon: ClipboardList },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <Shield className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
              <p className="text-sm text-muted-foreground">Manage users, markets, products, and orders</p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 mb-8">
          {statCards.map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-muted-foreground">
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
                <span className="text-xs">{stat.label}</span>
              </div>
              <p className="text-xl font-bold text-foreground">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        <div className="flex gap-2 mb-6 border-b pb-2 overflow-x-auto">
          {tabs.map(t => (
            <Button key={t.key} variant={tab === t.key ? "default" : "ghost"} onClick={() => setTab(t.key)} className="rounded-xl whitespace-nowrap text-xs">
              <t.icon className="mr-1 h-3.5 w-3.5" /> {t.label}
            </Button>
          ))}
        </div>

        {tab === "users" && <AdminUserManagement />}
        {tab === "markets" && <AdminMarketManagement />}
        {tab === "products" && <AdminProductManagement />}
        {tab === "categories" && <AdminCategoryManagement />}
        {tab === "discounts" && <AdminDiscountManagement />}
        {tab === "fees" && <div className="space-y-6"><AdminOrderFees /><AdminFeeConfiguration /></div>}
        {tab === "commission_reports" && <AdminCommissionReports />}
        {tab === "order_analysis" && <AdminOrderAnalysis />}
        {tab === "transactions" && <TransactionsReport viewerRole="admin" />}
        {tab === "analytics" && (
          <EarningsChart
            orders={allOrders}
            earningsField="total"
            earningsLabel="Revenue"
            secondaryField="platform_fee"
            secondaryLabel="Platform Fees"
            completedStatuses={["delivered", "buyer_confirmed", "packed", "in_delivery"]}
          />
        )}
        {tab === "carts" && <AdminCartManagement />}
        {tab === "orders" && <AdminOrderManagement />}
        {tab === "refunds" && <AdminRefundManagement />}
        {tab === "cms" && <AdminCMSPages />}
        {tab === "dynamic_sections" && <AdminDynamicSections />}
        {tab === "shop_settings" && (
          <div className="space-y-6">
            <AdminShopSettings />
            <AdminPaymentSettings />
          </div>
        )}
        {tab === "promotions" && <AdminPromotions />}
        {tab === "notifications" && <AdminNotificationsManagement />}
        {tab === "wallets" && <AdminWalletManagement />}
        {tab === "logs" && <AdminActivityLogs />}
        {tab === "village" && <VillageAdminPanel />}
        {tab === "support_chat" && <AdminSupportChat />}
      </main>
      <Footer />
    </div>
  );
};

export default AdminDashboard;

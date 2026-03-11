import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Shield, Users, Store, Package, TrendingUp, ShoppingCart, ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

interface UserWithRole {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  role: AppRole;
  role_id: string;
}

interface CartWithItems {
  id: string;
  user_id: string;
  market_id: string;
  status: string;
  created_at: string;
  user_name?: string;
  item_count: number;
  total: number;
}

const ROLES: AppRole[] = ["admin", "seller", "buyer", "agent", "driver"];

const AdminDashboard = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"users" | "carts">("users");
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [carts, setCarts] = useState<CartWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchUsers = async () => {
    const { data: profiles } = await supabase.from("profiles").select("*");
    const { data: roles } = await supabase.from("user_roles").select("*");
    if (!profiles || !roles) return;
    const merged: UserWithRole[] = profiles.map(p => {
      const r = roles.find(r => r.user_id === p.user_id);
      return {
        user_id: p.user_id,
        full_name: p.full_name,
        phone: p.phone,
        created_at: p.created_at,
        role: (r?.role as AppRole) || "buyer",
        role_id: r?.id || "",
      };
    });
    setUsers(merged);
  };

  const fetchCarts = async () => {
    const { data: cartsData } = await supabase.from("carts").select("*");
    const { data: profiles } = await supabase.from("profiles").select("user_id, full_name");
    if (!cartsData) return;

    const cartsList: CartWithItems[] = [];
    for (const c of cartsData) {
      const { data: items } = await supabase.from("cart_items").select("*").eq("cart_id", c.id);
      const profile = profiles?.find(p => p.user_id === c.user_id);
      cartsList.push({
        id: c.id,
        user_id: c.user_id,
        market_id: c.market_id,
        status: c.status,
        created_at: c.created_at,
        user_name: profile?.full_name || "Unknown",
        item_count: items?.length || 0,
        total: items?.reduce((s, i) => s + (i.unit_price as number) * (i.quantity as number), 0) || 0,
      });
    }
    setCarts(cartsList);
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchUsers(), fetchCarts()]).finally(() => setLoading(false));
  }, []);

  const changeRole = async (userId: string, roleId: string, newRole: AppRole) => {
    if (userId === user?.id) { toast.error("Cannot change your own role"); return; }
    const { error } = await supabase.from("user_roles").update({ role: newRole }).eq("id", roleId);
    if (error) toast.error("Failed to update role");
    else { toast.success("Role updated"); fetchUsers(); }
  };

  const filteredUsers = users.filter(u =>
    !search || u.full_name?.toLowerCase().includes(search.toLowerCase()) || u.role.includes(search.toLowerCase())
  );

  const stats = [
    { label: "Total Users", value: users.length.toString(), icon: Users },
    { label: "Active Carts", value: carts.filter(c => c.status === "active").length.toString(), icon: ShoppingCart },
    { label: "Sellers", value: users.filter(u => u.role === "seller").length.toString(), icon: Store },
    { label: "Admins", value: users.filter(u => u.role === "admin").length.toString(), icon: Shield },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        {/* Header */}
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Shield className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Admin Dashboard</h1>
            <p className="text-sm text-muted-foreground">Manage users, roles, and carts</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          {stats.map((stat) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <stat.icon className="h-4 w-4" />
                <span className="text-sm">{stat.label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <Button variant={tab === "users" ? "default" : "outline"} onClick={() => setTab("users")} className="rounded-xl">
            <Users className="mr-2 h-4 w-4" /> Users
          </Button>
          <Button variant={tab === "carts" ? "default" : "outline"} onClick={() => setTab("carts")} className="rounded-xl">
            <ShoppingCart className="mr-2 h-4 w-4" /> Carts
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        ) : tab === "users" ? (
          <div>
            <div className="mb-4 relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full rounded-xl border bg-muted/50 py-2 pl-10 pr-4 text-sm outline-none focus:border-primary focus:bg-background"
              />
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Name</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Phone</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Role</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.user_id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-medium text-foreground">{u.full_name || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{u.phone || "—"}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          onChange={e => changeRole(u.user_id, u.role_id, e.target.value as AppRole)}
                          disabled={u.user_id === user?.id}
                          className="rounded-lg border bg-background px-3 py-1.5 text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                        >
                          {ROLES.map(r => (
                            <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">No users found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-semibold text-foreground">User</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Market</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Items</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Created</th>
                </tr>
              </thead>
              <tbody>
                {carts.map(c => (
                  <tr key={c.id} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-medium text-foreground">{c.user_name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{c.market_id}</td>
                    <td className="px-4 py-3 text-foreground">{c.item_count}</td>
                    <td className="px-4 py-3 font-semibold text-foreground">{c.total.toLocaleString()} RWF</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        c.status === "active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                      }`}>{c.status}</span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
                {carts.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No carts found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default AdminDashboard;

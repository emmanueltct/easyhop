import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Search, Filter, ChevronLeft, ChevronRight, Trash2, Ban, Edit2, Check, ShieldCheck, ArrowUpDown, KeyRound, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

interface UserRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  blacklist_reason: string | null;
  created_at: string;
  auth_provider: string;
  role: AppRole;
  role_id: string;
}

const ROLES: AppRole[] = ["admin", "seller", "buyer", "agent", "driver", "order_support"];

const roleLabel = (r: string) =>
  r === "order_support" ? "Order Support" : r.charAt(0).toUpperCase() + r.slice(1);
const STATUSES = ["active", "blacklisted"];
const PAGE_SIZE = 10;

const roleBadgeColor: Record<string, string> = {
  admin: "bg-destructive/10 text-destructive border-destructive/20",
  seller: "bg-primary/10 text-primary border-primary/20",
  buyer: "bg-accent/10 text-accent-foreground border-accent/20",
  agent: "bg-secondary/10 text-secondary-foreground border-secondary/20",
  driver: "bg-muted text-muted-foreground border-border",
  order_support: "bg-blue-100 text-blue-800 border-blue-200",
};

const statusColor: Record<string, string> = {
  active: "bg-primary/10 text-primary",
  blacklisted: "bg-destructive/10 text-destructive",
};

export default function AdminUserManagement() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [sortAsc, setSortAsc] = useState(false);

  const [deleteDialog, setDeleteDialog] = useState<UserRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [blacklistDialog, setBlacklistDialog] = useState<UserRow | null>(null);
  const [blacklistReason, setBlacklistReason] = useState("");
  const [editDialog, setEditDialog] = useState<UserRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<AppRole>("buyer");
  const [editStatus, setEditStatus] = useState("active");
  const [pwdDialog, setPwdDialog] = useState<UserRow | null>(null);
  const [pwdValue, setPwdValue] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdResult, setPwdResult] = useState("");

  const generatePwd = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
    const bytes = new Uint32Array(14);
    crypto.getRandomValues(bytes);
    setPwdValue(Array.from(bytes, b => chars[b % chars.length]).join(""));
  };

  const handleResetPassword = async () => {
    if (!pwdDialog) return;
    if (pwdValue && pwdValue.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setPwdSaving(true);
    const { data, error } = await supabase.functions.invoke("admin-reset-password", {
      body: { user_id: pwdDialog.user_id, password: pwdValue || undefined },
    });
    setPwdSaving(false);
    if (error || (data as any)?.error) {
      toast.error((data as any)?.error || "Failed to reset password");
      return;
    }
    const newPwd = (data as any)?.password || pwdValue;
    setPwdResult(newPwd);
    navigator.clipboard?.writeText(newPwd).catch(() => {});
    await sendNotification(
      pwdDialog.user_id,
      "Password Reset",
      "An administrator reset your password. Please sign in with the new password and change it.",
    );
    toast.success("Password reset. New password copied to clipboard.");
  };

  const fetchUsers = async () => {
    setLoading(true);
    const { data: profiles } = await supabase.from("profiles").select("*");
    const { data: roles } = await supabase.from("user_roles").select("*");
    if (!profiles || !roles) { setLoading(false); return; }
    const merged: UserRow[] = profiles.map((p: any) => {
      const r = roles.find((r: any) => r.user_id === p.user_id);
      return {
        user_id: p.user_id,
        full_name: p.full_name,
        email: p.email,
        phone: p.phone,
        status: p.status || "active",
        blacklist_reason: p.blacklist_reason,
        created_at: p.created_at,
        auth_provider: p.auth_provider || "manual",
        role: (r?.role as AppRole) || "buyer",
        role_id: r?.id || "",
      };
    });
    setUsers(merged);
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  const logAction = async (action: string, affectedUserId: string, reason?: string, details?: any) => {
    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id,
      action,
      affected_user_id: affectedUserId,
      reason: reason || null,
      details: details || null,
    });
  };

  const sendNotification = async (userId: string, title: string, message: string, url: string = "/profile") => {
    await supabase.functions.invoke("notify-event", {
      body: {
        event_key: "admin.alert",
        user_ids: [userId],
        variables: { title, body: message },
        title_override: title,
        body_override: message,
        url_override: url,
      },
    });
  };

  const filtered = useMemo(() => {
    let result = users.filter(u => {
      const matchSearch = !search ||
        u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
        u.email?.toLowerCase().includes(search.toLowerCase()) ||
        u.phone?.toLowerCase().includes(search.toLowerCase()) ||
        u.user_id.toLowerCase().includes(search.toLowerCase()) ||
        u.role.includes(search.toLowerCase());
      const matchRole = roleFilter === "all" || u.role === roleFilter;
      const matchStatus = statusFilter === "all" || u.status === statusFilter;
      return matchSearch && matchRole && matchStatus;
    });
    result.sort((a, b) => {
      const da = new Date(a.created_at).getTime();
      const db = new Date(b.created_at).getTime();
      return sortAsc ? da - db : db - da;
    });
    return result;
  }, [users, search, roleFilter, statusFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, roleFilter, statusFilter]);

  const handleChangeRole = async (u: UserRow, newRole: AppRole) => {
    if (u.user_id === user?.id) { toast.error("Cannot change your own role"); return; }
    if (newRole === u.role) return;
    const oldRole = u.role;
    const { error } = await supabase.from("user_roles").update({ role: newRole }).eq("id", u.role_id);
    if (error) { toast.error("Failed to update role"); return; }
    await logAction("role_change", u.user_id, undefined, { old_role: oldRole, new_role: newRole });
    await sendNotification(u.user_id, "Role Updated", `Your role has been changed from ${oldRole} to ${newRole}.`);
    toast.success(`Role updated to ${newRole}`);
    fetchUsers();
  };

  const handleDelete = async () => {
    if (!deleteDialog || !deleteReason.trim()) { toast.error("Please provide a reason"); return; }
    await supabase.from("cart_items").delete().in("cart_id",
      (await supabase.from("carts").select("id").eq("user_id", deleteDialog.user_id)).data?.map(c => c.id) || []
    );
    await supabase.from("carts").delete().eq("user_id", deleteDialog.user_id);
    await supabase.from("notifications").delete().eq("user_id", deleteDialog.user_id);
    await supabase.from("user_roles").delete().eq("user_id", deleteDialog.user_id);
    const { error } = await supabase.from("profiles").delete().eq("user_id", deleteDialog.user_id);
    if (error) { toast.error("Failed to delete user"); return; }
    await logAction("user_deleted", deleteDialog.user_id, deleteReason);
    toast.success("User deleted");
    setDeleteDialog(null);
    setDeleteReason("");
    fetchUsers();
  };

  const handleBlacklist = async () => {
    if (!blacklistDialog) return;
    const isUnblacklist = blacklistDialog.status === "blacklisted";
    if (!isUnblacklist && !blacklistReason.trim()) { toast.error("Please provide a reason"); return; }
    const newStatus = isUnblacklist ? "active" : "blacklisted";
    const { error } = await supabase.from("profiles").update({
      status: newStatus,
      blacklist_reason: newStatus === "blacklisted" ? blacklistReason : null,
    }).eq("user_id", blacklistDialog.user_id);
    if (error) { toast.error("Failed to update status"); return; }
    await logAction(isUnblacklist ? "user_unblacklisted" : "user_blacklisted", blacklistDialog.user_id, blacklistReason || "Reactivated");
    await sendNotification(
      blacklistDialog.user_id,
      isUnblacklist ? "Account Reactivated" : "Account Blacklisted",
      isUnblacklist
        ? "Your account has been reactivated. You can now use the platform."
        : `Your account has been blacklisted. Reason: ${blacklistReason}`
    );
    toast.success(isUnblacklist ? "User reactivated" : "User blacklisted");
    setBlacklistDialog(null);
    setBlacklistReason("");
    fetchUsers();
  };

  const openEdit = (u: UserRow) => {
    setEditDialog(u);
    setEditName(u.full_name || "");
    setEditEmail(u.email || "");
    setEditPhone(u.phone || "");
    setEditRole(u.role);
    setEditStatus(u.status);
  };

  const handleEdit = async () => {
    if (!editDialog) return;
    const updates: any = { full_name: editName, email: editEmail, phone: editPhone, status: editStatus };
    if (editStatus !== "blacklisted") updates.blacklist_reason = null;
    const { error: profileError } = await supabase.from("profiles").update(updates).eq("user_id", editDialog.user_id);
    if (profileError) { toast.error("Failed to update user"); return; }
    if (editRole !== editDialog.role) {
      const { error: roleError } = await supabase.from("user_roles").update({ role: editRole }).eq("id", editDialog.role_id);
      if (roleError) { toast.error("Failed to update role"); return; }
      await logAction("role_change", editDialog.user_id, undefined, { old_role: editDialog.role, new_role: editRole });
    }
    await logAction("user_updated", editDialog.user_id, undefined, { name: editName, email: editEmail, phone: editPhone, status: editStatus, role: editRole });
    await sendNotification(editDialog.user_id, "Profile Updated", "Your profile information has been updated by an administrator.");
    toast.success("User updated");
    setEditDialog(null);
    fetchUsers();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, email, phone, ID..." className="pl-10" />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-[140px]">
            <Filter className="mr-2 h-3.5 w-3.5" />
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            {ROLES.map(r => <SelectItem key={r} value={r}>{roleLabel(r)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]">
            <Filter className="mr-2 h-3.5 w-3.5" />
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => setSortAsc(!sortAsc)} className="gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5" />
          {sortAsc ? "Oldest first" : "Newest first"}
        </Button>
        <span className="text-sm text-muted-foreground">{filtered.length} user{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-3 text-left font-semibold text-foreground text-xs">User ID</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Name</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Email</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Phone</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Provider</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Role</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Status</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Registered</th>
              <th className="px-3 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(u => (
                <motion.tr
                  key={u.user_id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="border-b hover:bg-muted/30 transition-colors"
                >
                  <td className="px-3 py-3 text-muted-foreground font-mono text-xs max-w-[100px] truncate" title={u.user_id}>
                    {u.user_id.slice(0, 8)}…
                  </td>
                  <td className="px-3 py-3 font-medium text-foreground">{u.full_name || "—"}</td>
                  <td className="px-3 py-3 text-muted-foreground">{u.email || "—"}</td>
                  <td className="px-3 py-3 text-muted-foreground">{u.phone || "—"}</td>
                  <td className="px-3 py-3">
                    <Badge variant="outline" className={u.auth_provider === "google" ? "bg-primary/5 text-primary border-primary/20" : "bg-muted text-muted-foreground border-border"}>
                      {u.auth_provider === "google" ? "Google" : "Manual"}
                    </Badge>
                  </td>
                  <td className="px-3 py-3">
                    {u.user_id === user?.id ? (
                      <Badge variant="outline" className={roleBadgeColor[u.role] || ""}>
                        {roleLabel(u.role)}
                      </Badge>
                    ) : (
                      <Select value={u.role} onValueChange={(v) => handleChangeRole(u, v as AppRole)}>
                        <SelectTrigger className="h-7 w-[110px] text-xs border-dashed">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map(r => (
                            <SelectItem key={r} value={r}>
                              <span className="flex items-center gap-1.5">
                                <span className={`h-2 w-2 rounded-full ${r === 'admin' ? 'bg-destructive' : r === 'seller' ? 'bg-primary' : r === 'agent' ? 'bg-secondary-foreground' : r === 'driver' ? 'bg-muted-foreground' : 'bg-accent'}`} />
                                {roleLabel(r)}
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor[u.status] || "bg-muted text-muted-foreground"}`}>
                      {u.status.charAt(0).toUpperCase() + u.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{new Date(u.created_at).toLocaleDateString()}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(u)} title="Edit">
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => { setPwdDialog(u); setPwdValue(""); setPwdResult(""); }}
                        title="Reset password"
                      >
                        <KeyRound className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={`h-8 w-8 ${u.status === "blacklisted" ? "text-primary hover:text-primary" : "text-amber-600 hover:text-amber-700"}`}
                        onClick={() => { setBlacklistDialog(u); setBlacklistReason(""); }}
                        disabled={u.user_id === user?.id}
                        title={u.status === "blacklisted" ? "Unblacklist" : "Blacklist"}
                      >
                        {u.status === "blacklisted" ? <ShieldCheck className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => { setDeleteDialog(u); setDeleteReason(""); }}
                        disabled={u.user_id === user?.id}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">No users found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Delete Dialog */}
      <Dialog open={!!deleteDialog} onOpenChange={() => setDeleteDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete User</DialogTitle>
            <DialogDescription>
              This will permanently remove <strong>{deleteDialog?.full_name || "this user"}</strong> and all their data. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Reason for deletion (required)..." value={deleteReason} onChange={e => setDeleteReason(e.target.value)} className="min-h-[80px]" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialog(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={!deleteReason.trim()}>
              <Trash2 className="mr-2 h-4 w-4" /> Delete User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Blacklist Dialog */}
      <Dialog open={!!blacklistDialog} onOpenChange={() => setBlacklistDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {blacklistDialog?.status === "blacklisted" ? "Remove from Blacklist" : "Blacklist User"}
            </DialogTitle>
            <DialogDescription>
              {blacklistDialog?.status === "blacklisted"
                ? `Reactivate ${blacklistDialog?.full_name || "this user"}'s account.`
                : `Blacklist ${blacklistDialog?.full_name || "this user"}. They will not be able to login or use the platform.`}
            </DialogDescription>
          </DialogHeader>
          {blacklistDialog?.status !== "blacklisted" && (
            <Textarea placeholder="Reason for blacklisting (required)..." value={blacklistReason} onChange={e => setBlacklistReason(e.target.value)} className="min-h-[80px]" />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBlacklistDialog(null)}>Cancel</Button>
            <Button
              variant={blacklistDialog?.status === "blacklisted" ? "default" : "destructive"}
              onClick={handleBlacklist}
              disabled={blacklistDialog?.status !== "blacklisted" && !blacklistReason.trim()}
            >
              {blacklistDialog?.status === "blacklisted" ? <ShieldCheck className="mr-2 h-4 w-4" /> : <Ban className="mr-2 h-4 w-4" />}
              {blacklistDialog?.status === "blacklisted" ? "Reactivate" : "Blacklist"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editDialog} onOpenChange={() => setEditDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>Update details for {editDialog?.full_name || "this user"}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Full Name</label>
              <Input value={editName} onChange={e => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Email</label>
              <Input value={editEmail} onChange={e => setEditEmail(e.target.value)} type="email" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Phone</label>
              <Input value={editPhone} onChange={e => setEditPhone(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Role</label>
              <Select value={editRole} onValueChange={v => setEditRole(v as AppRole)} disabled={editDialog?.user_id === user?.id}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map(r => <SelectItem key={r} value={r}>{roleLabel(r)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Status</label>
              <Select value={editStatus} onValueChange={setEditStatus} disabled={editDialog?.user_id === user?.id}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(null)}>Cancel</Button>
            <Button onClick={handleEdit}>
              <Check className="mr-2 h-4 w-4" /> Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!pwdDialog} onOpenChange={() => setPwdDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {pwdDialog?.full_name || pwdDialog?.email || "this user"}, or generate one automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-foreground">New password</label>
              <Input value={pwdValue} onChange={e => setPwdValue(e.target.value)} placeholder="Leave empty to auto-generate" />
            </div>
            <Button type="button" variant="secondary" onClick={generatePwd} className="w-full">
              <RefreshCw className="mr-2 h-4 w-4" /> Generate password
            </Button>
            {pwdResult && (
              <div className="rounded-lg border bg-muted p-3 text-sm">
                <p className="font-medium text-foreground">New password (copied):</p>
                <p className="font-mono break-all text-foreground">{pwdResult}</p>
                <p className="text-xs text-muted-foreground mt-1">Share it securely — it will not be shown again.</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPwdDialog(null)}>Close</Button>
            <Button onClick={handleResetPassword} disabled={pwdSaving}>
              <KeyRound className="mr-2 h-4 w-4" /> {pwdSaving ? "Resetting..." : "Reset Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

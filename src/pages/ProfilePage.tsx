import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { User, Save, MapPin, Lock, AlertCircle, RefreshCw, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { motion } from "framer-motion";
import { notifyEvent } from "@/lib/notify";

const ProfilePage = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const missingPhone = searchParams.get("missing") === "phone";
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileReload, setProfileReload] = useState(0);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState("");
  const [sector, setSector] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [locationDesc, setLocationDesc] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!user) return;
    const fetch = async () => {
      setLoading(true);
      setProfileError(null);
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (error) {
        setProfileError(error.message);
        setLoading(false);
        return;
      }
      if (data) {
        setProfile(data);
        setFullName(data.full_name || "");
        setPhone(data.phone || "");
        setDistrict((data as any).district || "");
        setSector((data as any).sector || "");
        setStreetAddress((data as any).street_address || "");
        setLocationDesc((data as any).location_description || "");
      }
      setLoading(false);
    };
    fetch();
  }, [user, profileReload]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    // Upsert so accounts created through Google (which may not have a profile row yet)
    // still get their details stored and visible to admins.
    const { error } = await supabase.from("profiles").upsert({
      user_id: user.id,
      full_name: fullName, phone, district, sector, street_address: streetAddress,
      location_description: locationDesc, profile_completed: !!(fullName && phone),
      email: profile?.email || user.email || "",
      auth_provider: profile?.auth_provider || ((user.app_metadata as any)?.provider === "google" ? "google" : "manual"),
    } as any, { onConflict: "user_id" });
    if (error) { toast.error(`Failed to update profile: ${error.message}`); setSaving(false); return; }
    await notifyEvent({
      event_key: "account.profile_updated",
      user_ids: [user.id],
      dedup_key: `profile-update-${user.id}-${Date.now()}`,
    });
    setProfile({ ...profile, user_id: user.id, full_name: fullName, phone, district, sector, street_address: streetAddress, location_description: locationDesc });
    setProfileError(null);
    toast.success("Profile updated!");
    setSaving(false);
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
    const bytes = new Uint32Array(14);
    crypto.getRandomValues(bytes);
    const pwd = Array.from(bytes, b => chars[b % chars.length]).join("");
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setShowPassword(true);
    navigator.clipboard?.writeText(pwd).then(
      () => toast.success("New password generated and copied. Click Change Password to apply."),
      () => toast.success("New password generated. Copy it before saving.")
    );
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    if (newPassword !== confirmPassword) { toast.error("Passwords do not match"); return; }
    setChangingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) { toast.error("Failed to change password: " + error.message); setChangingPassword(false); return; }
    if (user) {
      await notifyEvent({
        event_key: "account.security_alert",
        user_ids: [user.id],
        variables: { message: "Your password was changed. If this wasn't you, contact support immediately." },
        dedup_key: `pwd-change-${user.id}-${Date.now()}`,
      });
    }
    toast.success("Password changed successfully!");
    setNewPassword(""); setConfirmPassword("");
    setChangingPassword(false);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container py-20 text-center text-muted-foreground">Please sign in to view your profile</main>
        <Footer />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container py-20 flex justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-2xl">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
              <User className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">My Profile</h1>
              <p className="text-sm text-muted-foreground">{profile?.email || user.email}</p>
            </div>
          </div>

          <div className="space-y-6">
            {profileError && (
              <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 text-sm">
                  <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-destructive">Could not load your profile</p>
                    <p className="text-muted-foreground">Your phone status could not be checked. Please retry; no phone number is being assumed missing.</p>
                  </div>
                </div>
                <Button type="button" variant="outline" onClick={() => { setLoading(true); setProfileReload(value => value + 1); }}>
                  <RefreshCw className="h-4 w-4 mr-2" /> Retry
                </Button>
              </div>
            )}
            {missingPhone && !loading && !profileError && !(phone || "").replace(/\D/g, "") && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-destructive">Phone number required</p>
                  <p className="text-muted-foreground">Add your phone below to continue using the app.</p>
                </div>
              </div>
            )}
            {/* Personal Info */}
            <div className="rounded-xl border bg-card p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4">Personal Information</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Full Name</Label><Input value={fullName} onChange={e => setFullName(e.target.value)} className="mt-1" /></div>
                <div>
                  <Label>Phone {missingPhone && !profileError && <span className="text-destructive">*</span>}</Label>
                  <Input value={phone} onChange={e => setPhone(e.target.value)} className={`mt-1 ${missingPhone && !profileError && !(phone || "").replace(/\D/g, "") ? "border-destructive" : ""}`} placeholder="+250 787394116" />
                </div>
                <div><Label>Email</Label><Input value={profile?.email || user.email || ""} disabled className="mt-1 bg-muted" /></div>
                <div><Label>Auth Provider</Label><Input value={profile?.auth_provider || "manual"} disabled className="mt-1 bg-muted capitalize" /></div>
              </div>
            </div>

            {/* Address */}
            <div className="rounded-xl border bg-card p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" /> Address
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>District</Label><Input value={district} onChange={e => setDistrict(e.target.value)} className="mt-1" /></div>
                <div><Label>Sector</Label><Input value={sector} onChange={e => setSector(e.target.value)} className="mt-1" /></div>
                <div className="sm:col-span-2"><Label>Street Address</Label><Input value={streetAddress} onChange={e => setStreetAddress(e.target.value)} className="mt-1" /></div>
                <div className="sm:col-span-2">
                  <Label>Location Description</Label>
                  <Textarea value={locationDesc} onChange={e => setLocationDesc(e.target.value)} className="mt-1" placeholder="e.g., Blue gate near primary school" rows={2} />
                </div>
              </div>
            </div>

            <Button onClick={handleSave} disabled={saving || !!profileError} className="w-full rounded-xl" size="lg">
              <Save className="h-4 w-4 mr-2" /> {saving ? "Saving..." : "Save Profile"}
            </Button>

            {/* Password */}
            <div className="rounded-xl border bg-card p-6">
              <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <Lock className="h-4 w-4 text-primary" /> Change Password
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>New Password</Label><Input type={showPassword ? "text" : "password"} value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1" /></div>
                <div><Label>Confirm Password</Label><Input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="mt-1" /></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={handleChangePassword} disabled={changingPassword} variant="outline" className="rounded-xl">
                  {changingPassword ? "Changing..." : "Change Password"}
                </Button>
                <Button type="button" onClick={generatePassword} variant="secondary" className="rounded-xl">
                  <RefreshCw className="h-4 w-4 mr-2" /> Generate password
                </Button>
                <Button type="button" onClick={() => setShowPassword(v => !v)} variant="ghost" className="rounded-xl">
                  {showPassword ? <EyeOff className="h-4 w-4 mr-2" /> : <Eye className="h-4 w-4 mr-2" />}
                  {showPassword ? "Hide" : "Show"}
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
};

export default ProfilePage;

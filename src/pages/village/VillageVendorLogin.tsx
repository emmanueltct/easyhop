import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Store } from "lucide-react";
import { toast } from "sonner";

const normalizeDigits = (raw: string) => (raw || "").replace(/\D/g, "");

const VillageVendorLogin = () => {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizeDigits(phone);
    if (digits.length < 6) return toast.error("Enter a valid phone number");
    if (!password) return toast.error("Enter your password");
    setLoading(true);
    try {
      const email = `vendor-${digits}@village.local`;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      // Check whether vendor must change password
      const { data: vendor } = await supabase
        .from("village_vendors")
        .select("must_change_password")
        .eq("phone", phone.trim())
        .maybeSingle();
      if (vendor?.must_change_password) {
        toast.info("Please set a new password");
        navigate("/village/vendor/change-password");
      } else {
        navigate("/village/vendor");
      }
    } catch (e: any) {
      toast.error(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-md">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/village"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <Store className="h-5 w-5" />
            <h1 className="text-xl font-bold">Vendor Sign In</h1>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Sign in with your phone number. First-time users: your password is the last 6 digits of your phone number.
          </p>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label htmlFor="phone">Phone number</Label>
              <Input id="phone" placeholder="07xxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} />
            </div>
            <div>
              <Label htmlFor="pw">Password</Label>
              <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={100} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default VillageVendorLogin;

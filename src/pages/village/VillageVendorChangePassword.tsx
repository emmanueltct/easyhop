import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const VillageVendorChangePassword = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw1.length < 6) return toast.error("Password must be at least 6 characters");
    if (pw1 !== pw2) return toast.error("Passwords do not match");
    if (!user) return toast.error("Not signed in");
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw1 });
      if (error) throw error;
      // Clear the must_change_password flag on the linked vendor row
      await supabase
        .from("village_vendors")
        .update({ must_change_password: false })
        .eq("user_id", user.id);
      toast.success("Password updated");
      navigate("/village/vendor");
    } catch (e: any) {
      toast.error(e.message || "Failed to update password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-md">
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <KeyRound className="h-5 w-5" />
            <h1 className="text-xl font-bold">Set a new password</h1>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            For your security, please choose a new password before continuing.
          </p>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label htmlFor="pw1">New password</Label>
              <Input id="pw1" type="password" value={pw1} onChange={(e) => setPw1(e.target.value)} maxLength={100} />
            </div>
            <div>
              <Label htmlFor="pw2">Confirm new password</Label>
              <Input id="pw2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} maxLength={100} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Saving…" : "Save password"}
            </Button>
          </form>
        </Card>
      </main>
      <Footer />
    </div>
  );
};

export default VillageVendorChangePassword;

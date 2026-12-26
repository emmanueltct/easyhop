import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// Allowed routes a user without a phone number can still visit.
const ALLOWED_NO_PHONE = new Set([
  "/profile",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/driver-login",
]);

const RequirePhone = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [hasPhone, setHasPhone] = useState<boolean | null>(null);

  useEffect(() => {
    if (!user) {
      setHasPhone(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("phone")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        // A failed lookup is unknown, not evidence that the profile has no phone.
        setHasPhone(null);
        toast.error("Could not check your profile", {
          description: "Please try again from My Profile.",
          duration: 5000,
        });
        navigate("/profile?profileLookup=failed", { replace: true });
        return;
      }
      const digits = (data?.phone ?? "").replace(/\D/g, "");
      setHasPhone(digits.length >= 7);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, location.pathname, navigate]);

  useEffect(() => {
    if (!user || hasPhone === null || hasPhone) return;
    const path = location.pathname;
    if (ALLOWED_NO_PHONE.has(path) || path.startsWith("/page/")) return;
    // Village vendor pages are self-contained — phone is set by admin via vendor record
    if (path.startsWith("/village/vendor")) return;
    toast.error("Please add your phone number to continue.", {
      description: "It's required so couriers and sellers can reach you.",
      duration: 5000,
    });
    navigate("/profile?missing=phone", { replace: true });
  }, [user, hasPhone, location.pathname, navigate]);

  return null;
};

export default RequirePhone;

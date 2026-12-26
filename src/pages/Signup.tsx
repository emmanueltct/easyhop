import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, ArrowRight, User, ShoppingBasket, Truck, Store, Phone, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { lovable } from "@/integrations/lovable/index";
import BrandLogo from "@/components/shared/BrandLogo";
import { supabase } from "@/integrations/supabase/client";

const Signup = () => {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const { signUp } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawReturnTo = searchParams.get("returnTo") || "";
  const returnTo = rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") ? rawReturnTo : "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast({ title: "Password too short", description: "Use at least 6 characters.", variant: "destructive" });
      return;
    }
    const cleanPhone = phone.trim();
    if (cleanPhone.length < 7) {
      toast({ title: "Phone required", description: "Please provide a valid phone number.", variant: "destructive" });
      return;
    }
    if (!navigator.onLine) {
      toast({ title: "You're offline", description: "Connect to the internet to create your account.", variant: "destructive" });
      return;
    }
    setIsLoading(true);
    try {
      const { error } = await signUp(email, password, fullName);
      if (error) {
        toast({ title: "Signup failed", description: error.message, variant: "destructive" });
        return;
      }
      // Persist phone immediately on the profile for the just-created user (handle_new_user already inserted the row).
      try {
        const { data: { user: u } } = await supabase.auth.getUser();
        if (u) {
          await supabase.from("profiles").update({ phone: cleanPhone }).eq("user_id", u.id);
        }
      } catch (e) {
        console.error("phone save failed", e);
      }
      toast({ title: "Account created!", description: "Check your email to verify your account." });
      navigate(`/login${returnTo !== "/" ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`);
    } catch {
      toast({
        title: navigator.onLine ? "Signup failed" : "You're offline",
        description: navigator.onLine
          ? "We couldn't reach the signup service. Please try again."
          : "Connect to the internet to create your account.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!navigator.onLine) {
      toast({ title: "You're offline", description: "Connect to the internet to sign up with Google.", variant: "destructive" });
      return;
    }
    setIsGoogleLoading(true);
    try {
      const { error } = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (error) {
        toast({ title: "Google sign-in failed", description: String(error), variant: "destructive" });
      }
    } catch {
      toast({
        title: navigator.onLine ? "Google sign-in failed" : "You're offline",
        description: navigator.onLine
          ? "We couldn't reach the sign-in service. Please try again."
          : "Connect to the internet to sign up with Google.",
        variant: "destructive",
      });
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const features = [
    { icon: ShoppingBasket, label: "Fresh produce from local markets" },
    { icon: Store, label: "Support local Rwandan farmers" },
    { icon: Truck, label: "Fast delivery to your doorstep" },
  ];

  return (
    <div className="flex min-h-screen">
      {/* Left panel — decorative */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden items-center justify-center p-12"
        style={{ background: "linear-gradient(160deg, hsl(var(--market-brown)) 0%, hsl(var(--primary)) 60%, hsl(var(--market-leaf)) 100%)" }}
      >
        <div className="absolute inset-0 opacity-5">
          <svg width="100%" height="100%">
            <pattern id="dots" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.5" fill="currentColor" className="text-primary-foreground" />
            </pattern>
            <rect width="100%" height="100%" fill="url(#dots)" />
          </svg>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="relative z-10 text-primary-foreground max-w-md"
        >
          <div className="mb-8 inline-flex rounded-2xl bg-primary-foreground px-5 py-3 shadow-lift">
            <img
              src="/sokofresh-logo.png"
              alt="SokoFresh — Fresher, cheaper, closer to you"
              className="h-12 w-auto sm:h-14"
            />
          </div>
          <h2 className="text-4xl font-extrabold leading-tight">
            Join the <br />
            <span className="text-accent">SokoFresh</span> <br />
            Community
          </h2>
          <p className="mt-4 text-lg text-primary-foreground/75">
            Your gateway to Rwanda's freshest local markets, delivered with care.
          </p>

          <div className="mt-10 space-y-4">
            {features.map((f, i) => (
              <motion.div
                key={f.label}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.4 + i * 0.15 }}
                className="flex items-center gap-3"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/10 backdrop-blur-sm">
                  <f.icon className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium text-primary-foreground/90">{f.label}</span>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 items-center justify-center bg-background p-6 sm:p-12">
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          {/* Top bar with Home button */}
          <div className="mb-4 flex justify-end">
            <Button asChild variant="ghost" size="sm" className="gap-2 rounded-xl">
              <Link to="/">
                <Home className="h-4 w-4" /> Home
              </Link>
            </Button>
          </div>

          {/* Logo */}
          <BrandLogo className="mb-2 transition-transform hover:scale-[1.02]" />

          <h1 className="mt-6 text-3xl font-bold text-foreground">Create your account</h1>
          <p className="mt-1 text-muted-foreground">Start shopping from local markets today</p>

          {/* Google button */}
          <Button
            type="button"
            variant="outline"
            className="mt-8 w-full h-12 gap-3 text-base font-medium border-border hover:bg-muted/50 transition-colors"
            onClick={handleGoogleSignIn}
            disabled={isGoogleLoading}
          >
            {isGoogleLoading ? (
              <span className="animate-spin h-5 w-5 border-2 border-muted-foreground border-t-transparent rounded-full" />
            ) : (
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
            )}
            Continue with Google
          </Button>

          {/* Divider */}
          <div className="my-6 flex items-center gap-4">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName" className="text-sm font-semibold">Full name</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="fullName"
                  type="text"
                  placeholder="John Doe"
                  className="h-12 pl-11 text-base rounded-xl border-border bg-muted/30 focus:bg-background transition-colors"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold">Email address</Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  className="h-12 pl-11 text-base rounded-xl border-border bg-muted/30 focus:bg-background transition-colors"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone" className="text-sm font-semibold">Phone number</Label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="phone"
                  type="tel"
                  placeholder="+250 787394116"
                  className="h-12 pl-11 text-base rounded-xl border-border bg-muted/30 focus:bg-background transition-colors"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  minLength={7}
                />
              </div>
              <p className="text-xs text-muted-foreground">We need this to contact you about deliveries.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-semibold">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 6 characters"
                  className="h-12 pl-11 pr-11 text-base rounded-xl border-border bg-muted/30 focus:bg-background transition-colors"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-base font-semibold rounded-xl gap-2 shadow-market hover:shadow-card-hover transition-all"
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="animate-spin h-5 w-5 border-2 border-primary-foreground border-t-transparent rounded-full" />
              ) : (
                <>
                  Create Account
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to={returnTo !== "/" ? `/login?returnTo=${encodeURIComponent(returnTo)}` : "/login"} className="font-semibold text-primary hover:text-primary/80 transition-colors">
              Sign in
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export default Signup;

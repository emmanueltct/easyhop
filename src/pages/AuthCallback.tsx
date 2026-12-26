import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

const AuthCallback = () => {
  const { session, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get("next") || "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center" role="status" aria-live="polite">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="mt-3 text-sm text-muted-foreground">Completing sign in…</p>
        </div>
      </main>
    );
  }

  return (
    <Navigate
      to={session ? next : `/login${next !== "/" ? `?returnTo=${encodeURIComponent(next)}` : ""}`}
      replace
    />
  );
};

export default AuthCallback;

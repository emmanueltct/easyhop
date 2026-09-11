import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

const roleRoutes: Record<string, string> = {
  admin: "/admin",
  seller: "/seller",
  buyer: "/",
  agent: "/agent",
  driver: "/driver",
  order_support: "/order-support",
};

const RoleRedirect = () => {
  const { role, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const target = role ? (roleRoutes[role] || "/") : "/";
  return <Navigate to={target} replace />;
};

export default RoleRedirect;

import { useAuth } from "@/contexts/AuthContext";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";
import VillageTransactionsReport from "@/components/village/VillageTransactionsReport";
import { Navigate } from "react-router-dom";

const VillageMyReports = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return (
    <VillageBuyerLayout title="My Purchase Report" back={{ to: "/village/my-orders", label: "My Orders" }} contentMaxWidth="max-w-6xl">
      <VillageTransactionsReport scope={{ buyerUserId: user.id }} title="My Village Purchases" />
    </VillageBuyerLayout>
  );
};

export default VillageMyReports;

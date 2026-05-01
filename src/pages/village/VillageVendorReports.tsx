import { VillageVendorGuard } from "@/hooks/useCurrentVillageVendor";
import VillageTransactionsReport from "@/components/village/VillageTransactionsReport";

const VillageVendorReports = () => (
  <VillageVendorGuard title="Reports">
    {(v) => <VillageTransactionsReport scope={{ vendorId: v.id }} title="My Shop Transactions" />}
  </VillageVendorGuard>
);

export default VillageVendorReports;

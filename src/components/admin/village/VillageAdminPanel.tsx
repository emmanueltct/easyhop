import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import VillageSettings from "./VillageSettings";
import VillageLocations from "./VillageLocations";
import VillageVendorsAdmin from "./VillageVendorsAdmin";
import VillageProductsAdmin from "./VillageProductsAdmin";
import VillageVendorProducts from "./VillageVendorProducts";
import VillageProposalsAdmin from "./VillageProposalsAdmin";
import VillageUnitsAdmin from "./VillageUnitsAdmin";
import VillageOrders from "./VillageOrders";
import VillageReports from "./VillageReports";
import VillageTrackingLinksAdmin from "./VillageTrackingLinksAdmin";

const VillageAdminPanel = () => {
  const [tab, setTab] = useState("orders");
  return (
    <div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="tracking_links">Tracking Links</TabsTrigger>
          <TabsTrigger value="vendors">Vendors</TabsTrigger>
          <TabsTrigger value="vendor_products">Vendor Products</TabsTrigger>
          <TabsTrigger value="proposals">Proposals</TabsTrigger>
          <TabsTrigger value="products">Catalog</TabsTrigger>
          <TabsTrigger value="units">Units</TabsTrigger>
          <TabsTrigger value="locations">Locations</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <div className="mt-4">
          <TabsContent value="orders"><VillageOrders /></TabsContent>
          <TabsContent value="reports"><VillageReports /></TabsContent>
          <TabsContent value="tracking_links"><VillageTrackingLinksAdmin /></TabsContent>
          <TabsContent value="vendors"><VillageVendorsAdmin /></TabsContent>
          <TabsContent value="vendor_products"><VillageVendorProducts /></TabsContent>
          <TabsContent value="proposals"><VillageProposalsAdmin /></TabsContent>
          <TabsContent value="products"><VillageProductsAdmin /></TabsContent>
          <TabsContent value="units"><VillageUnitsAdmin /></TabsContent>
          <TabsContent value="locations"><VillageLocations /></TabsContent>
          <TabsContent value="settings"><VillageSettings /></TabsContent>
        </div>
      </Tabs>
    </div>
  );
};

export default VillageAdminPanel;

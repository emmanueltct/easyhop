import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ClipboardList, Package, CheckCircle } from "lucide-react";

const AgentDashboard = () => {
  const stats = [
    { label: "Assigned Orders", value: "0", icon: ClipboardList },
    { label: "Packing", value: "0", icon: Package },
    { label: "Completed", value: "0", icon: CheckCircle },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/20">
            <ClipboardList className="h-6 w-6 text-accent-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Agent Dashboard</h1>
            <p className="text-sm text-muted-foreground">Manage assigned orders</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border bg-card p-6 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <stat.icon className="h-4 w-4" />
                <span className="text-sm">{stat.label}</span>
              </div>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default AgentDashboard;

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export type VillageCartItem = {
  product_id: string | null;
  vendor_product_id?: string | null;
  product_name: string;
  unit: string;
  quantity: number;
  unit_price: number;
  image_url?: string | null;
};

type State = {
  vendor_id: string | null;
  items: VillageCartItem[];
};

type Ctx = State & {
  addItem: (vendorId: string, item: VillageCartItem) => void;
  removeItem: (idx: number) => void;
  clear: () => void;
  setQuantity: (idx: number, qty: number) => void;
};

const VillageCartContext = createContext<Ctx | null>(null);
const KEY = "village_cart_v1";

export const VillageCartProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<State>({ vendor_id: null, items: [] });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  const addItem = (vendorId: string, item: VillageCartItem) => {
    setState((s) => {
      if (s.vendor_id && s.vendor_id !== vendorId) {
        return { vendor_id: vendorId, items: [item] };
      }
      return { vendor_id: vendorId, items: [...s.items, item] };
    });
  };

  const removeItem = (idx: number) =>
    setState((s) => ({ ...s, items: s.items.filter((_, i) => i !== idx) }));

  const setQuantity = (idx: number, qty: number) =>
    setState((s) => ({ ...s, items: s.items.map((it, i) => (i === idx ? { ...it, quantity: qty } : it)) }));

  const clear = () => setState({ vendor_id: null, items: [] });

  return (
    <VillageCartContext.Provider value={{ ...state, addItem, removeItem, clear, setQuantity }}>
      {children}
    </VillageCartContext.Provider>
  );
};

export const useVillageCart = () => {
  const ctx = useContext(VillageCartContext);
  if (!ctx) throw new Error("useVillageCart must be used within VillageCartProvider");
  return ctx;
};

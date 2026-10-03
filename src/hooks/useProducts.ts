import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface DbVariation {
  id: string;
  unit: string;
  quantity: number;
  price: number;
  optionTitle?: string | null;
  optionDescription?: string | null;
  optionImage?: string | null;
}

export interface DbMarketPrice {
  listingId: string;
  marketId: string;
  sellerId: string;
  sellerName: string;
  status: string;
  /** Seller temporarily closed this listing — no one can add it to a cart */
  closed?: boolean;
  closedNote?: string | null;
  sellerImageUrl?: string | null;
  variations: DbVariation[];
}


export interface DbProduct {
  id: string;
  name: string;
  description: string;
  category: string;
  categoryId: string;
  image_url: string | null;
  allowAmountRequest: boolean;
  minRequestAmount: number | null;
  maxRequestAmount: number | null;
  createdBy: string;
  marketPrices: DbMarketPrice[];
}

export interface DbCategory {
  id: string;
  name: string;
  icon: string;
}

export const useCategories = () => {
  const [categories, setCategories] = useState<DbCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from("categories").select("*").order("name");
      setCategories((data as DbCategory[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  return { categories, loading };
};

export const useProducts = (marketId?: string) => {
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);

      // Get all products with category
      const { data: prods } = await supabase
        .from("products")
        .select("*, categories(name, icon)")
        .order("created_at", { ascending: false });

      if (!prods) { setProducts([]); setLoading(false); return; }

      // Get all listings
      let listingsQuery = supabase.from("product_market_listings").select("*").neq("status", "hidden");
      if (marketId) listingsQuery = listingsQuery.eq("market_id", marketId);
      const { data: allListings } = await listingsQuery;

      // Get all variations
      const listingIds = (allListings || []).map((l: any) => l.id);
      let allVariations: any[] = [];
      if (listingIds.length > 0) {
        const { data: vars } = await supabase.from("product_variations").select("*").in("listing_id", listingIds);
        allVariations = vars || [];
      }

      // Get seller names
      const sellerIds = [...new Set((allListings || []).map((l: any) => l.seller_id))];
      let sellerMap: Record<string, string> = {};
      if (sellerIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", sellerIds);
        (profiles || []).forEach((p: any) => { sellerMap[p.user_id] = p.full_name || "Unknown Seller"; });
      }

      const result: DbProduct[] = prods.map((p: any) => {
        const pListings = (allListings || []).filter((l: any) => l.product_id === p.id);
        const marketPrices: DbMarketPrice[] = pListings.map((l: any) => ({
          listingId: l.id,
          marketId: l.market_id,
          sellerId: l.seller_id,
          sellerName: sellerMap[l.seller_id] || "Unknown",
          status: l.status,
          closed: !!(l as any).closed,
          closedNote: (l as any).closed_note ?? null,
          sellerImageUrl: (l as any).seller_image_url ?? null,
          variations: allVariations.filter((v: any) => v.listing_id === l.id).map((v: any) => ({
            id: v.id, unit: v.unit, quantity: Number(v.quantity), price: v.price,
            optionTitle: v.option_title || null, optionDescription: v.option_description || null, optionImage: v.option_image || null,
          })),
        }));

        return {
          id: p.id,
          name: p.name,
          description: p.description,
          category: (p as any).categories?.name || "Uncategorized",
          categoryId: p.category_id || "",
          image_url: p.image_url,
          allowAmountRequest: p.allow_amount_request,
          minRequestAmount: (p as any).min_request_amount ?? null,
          maxRequestAmount: (p as any).max_request_amount ?? null,
          createdBy: p.created_by,
          marketPrices,
        };
      });

      // If filtering by market, only show products that have listings in that market
      const filtered = marketId ? result.filter(p => p.marketPrices.length > 0) : result;
      setProducts(filtered);
      setLoading(false);
    };
    fetch();
  }, [marketId]);

  return { products, loading };
};

export const useProduct = (productId: string | undefined) => {
  const [product, setProduct] = useState<DbProduct | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!productId) { setLoading(false); return; }
    const fetch = async () => {
      setLoading(true);
      const { data: p } = await supabase
        .from("products")
        .select("*, categories(name, icon)")
        .eq("id", productId)
        .single();

      if (!p) { setProduct(null); setLoading(false); return; }

      const { data: listingsData } = await supabase.from("product_market_listings").select("*").eq("product_id", p.id).neq("status", "hidden");
      const listingIds = (listingsData || []).map((l: any) => l.id);
      let allVariations: any[] = [];
      if (listingIds.length > 0) {
        const { data: vars } = await supabase.from("product_variations").select("*").in("listing_id", listingIds);
        allVariations = vars || [];
      }

      const sellerIds = [...new Set((listingsData || []).map((l: any) => l.seller_id))];
      let sellerMap: Record<string, string> = {};
      if (sellerIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", sellerIds);
        (profiles || []).forEach((pr: any) => { sellerMap[pr.user_id] = pr.full_name || "Unknown"; });
      }

      const marketPrices: DbMarketPrice[] = (listingsData || []).map((l: any) => ({
        listingId: l.id,
        marketId: l.market_id,
        sellerId: l.seller_id,
        sellerName: sellerMap[l.seller_id] || "Unknown",
        status: l.status,
        closed: !!(l as any).closed,
        closedNote: (l as any).closed_note ?? null,
          sellerImageUrl: (l as any).seller_image_url ?? null,
        variations: allVariations.filter((v: any) => v.listing_id === l.id).map((v: any) => ({
          id: v.id, unit: v.unit, quantity: Number(v.quantity), price: v.price,
          optionTitle: v.option_title || null, optionDescription: v.option_description || null, optionImage: v.option_image || null,
        })),
      }));

      setProduct({
        id: p.id, name: p.name, description: p.description,
        category: (p as any).categories?.name || "Uncategorized",
        categoryId: p.category_id || "",
        image_url: p.image_url, allowAmountRequest: p.allow_amount_request,
        minRequestAmount: (p as any).min_request_amount ?? null,
        maxRequestAmount: (p as any).max_request_amount ?? null,
        createdBy: p.created_by, marketPrices,
      });
      setLoading(false);
    };
    fetch();
  }, [productId]);

  return { product, loading };
};

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceKey);

  const results: string[] = [];

  // Create categories if empty
  const { data: existingCats } = await supabase.from("categories").select("id");
  let categoryIds: string[] = (existingCats || []).map((c: any) => c.id);
  
  if (categoryIds.length === 0) {
    const cats = [
      { name: "Fruits", icon: "🍎" },
      { name: "Vegetables", icon: "🥕" },
      { name: "Grains & Cereals", icon: "🌾" },
      { name: "Dairy & Eggs", icon: "🥚" },
      { name: "Meat & Fish", icon: "🥩" },
      { name: "Spices & Herbs", icon: "🌿" },
      { name: "Beverages", icon: "🥤" },
      { name: "Snacks", icon: "🍿" },
    ];
    const { data: newCats } = await supabase.from("categories").insert(cats).select("id");
    categoryIds = (newCats || []).map((c: any) => c.id);
    results.push(`Created ${categoryIds.length} categories`);
  }

  // Create markets if fewer than 5
  const { data: existingMarkets } = await supabase.from("markets").select("id");
  let marketIds: string[] = (existingMarkets || []).map((m: any) => m.id);

  if (marketIds.length < 5) {
    const newMarkets = [
      { name: "Kigali Modern Market", description: "The largest modern market in Kigali", lat: -1.9441, lng: 29.8739, address: "KN 5 Rd, Kigali" },
      { name: "Kimironko Market", description: "Popular local market for fresh produce and crafts", lat: -1.9397, lng: 29.8997, address: "KG 17 Ave, Kimironko" },
      { name: "Nyamata Market", description: "Rural market with farm-fresh produce at best prices", lat: -2.1467, lng: 29.9889, address: "Nyamata Town" },
      { name: "Nyabugogo Market", description: "Bustling wholesale and retail market near bus terminal", lat: -1.9350, lng: 29.8555, address: "Nyabugogo, Kigali" },
      { name: "Kicukiro Market", description: "Growing market serving the Kicukiro district", lat: -1.9750, lng: 29.9050, address: "Kicukiro District" },
    ].filter(m => !(existingMarkets || []).some((em: any) => em.name === m.name));
    
    if (newMarkets.length > 0) {
      const { data: created } = await supabase.from("markets").insert(newMarkets).select("id");
      marketIds = [...marketIds, ...(created || []).map((m: any) => m.id)];
      results.push(`Created ${newMarkets.length} markets`);
    }
  }

  // Create dummy users via auth
  const roles = ["seller", "buyer", "agent", "driver"];
  const dummyUsers: { email: string; role: string; name: string }[] = [];
  
  // 5 sellers, 10 buyers, 3 agents, 3 drivers
  for (let i = 1; i <= 5; i++) dummyUsers.push({ email: `seller${i}@test.com`, role: "seller", name: `Seller ${i}` });
  for (let i = 1; i <= 10; i++) dummyUsers.push({ email: `buyer${i}@test.com`, role: "buyer", name: `Buyer ${i}` });
  for (let i = 1; i <= 3; i++) dummyUsers.push({ email: `agent${i}@test.com`, role: "agent", name: `Agent ${i}` });
  for (let i = 1; i <= 3; i++) dummyUsers.push({ email: `driver${i}@test.com`, role: "driver", name: `Driver ${i}` });

  const createdUserIds: Record<string, string[]> = { seller: [], buyer: [], agent: [], driver: [] };

  for (const u of dummyUsers) {
    // Check if user already exists
    const { data: existingProfile } = await supabase.from("profiles").select("user_id").eq("email", u.email).limit(1);
    if (existingProfile && existingProfile.length > 0) {
      createdUserIds[u.role].push(existingProfile[0].user_id);
      continue;
    }

    const { data: authUser, error } = await supabase.auth.admin.createUser({
      email: u.email,
      password: "Test1234!",
      email_confirm: true,
      user_metadata: { full_name: u.name },
    });

    if (error || !authUser?.user) {
      results.push(`Failed to create ${u.email}: ${error?.message}`);
      continue;
    }

    const uid = authUser.user.id;
    createdUserIds[u.role].push(uid);

    // Update role (handle_new_user trigger creates buyer role by default)
    if (u.role !== "buyer") {
      await supabase.from("user_roles").update({ role: u.role } as any).eq("user_id", uid);
    }

    // Update profile name
    await supabase.from("profiles").update({ full_name: u.name }).eq("user_id", uid);
  }

  results.push(`Users: ${createdUserIds.seller.length} sellers, ${createdUserIds.buyer.length} buyers, ${createdUserIds.agent.length} agents, ${createdUserIds.driver.length} drivers`);

  // Create drivers table entries for driver users
  for (const driverId of createdUserIds.driver) {
    const { data: existing } = await supabase.from("drivers").select("id").eq("user_id", driverId).limit(1);
    if (!existing || existing.length === 0) {
      const idx = createdUserIds.driver.indexOf(driverId);
      await supabase.from("drivers").insert({
        user_id: driverId,
        name: `Driver ${idx + 1}`,
        phone: `+25078000${1000 + idx}`,
        vehicle_plate: `RAD ${100 + idx}A`,
        registered_by: createdUserIds.seller[0] || createdUserIds.agent[0] || driverId,
      });
    }
  }
  results.push("Driver records created");

  // Create products and listings
  const productNames = [
    { name: "Fresh Tomatoes", cat: 1, desc: "Vine-ripened tomatoes" },
    { name: "Sweet Bananas", cat: 0, desc: "Locally harvested sweet bananas" },
    { name: "Ripe Avocados", cat: 0, desc: "Creamy ripe avocados" },
    { name: "Farm Eggs", cat: 3, desc: "Free-range eggs" },
    { name: "Irish Potatoes", cat: 1, desc: "Fresh quality potatoes" },
    { name: "Red Onions", cat: 1, desc: "Essential red onions" },
    { name: "Green Cabbage", cat: 1, desc: "Fresh crunchy cabbage" },
    { name: "Rice (Local)", cat: 2, desc: "Premium local rice" },
    { name: "Dried Beans", cat: 2, desc: "Nutritious dried beans" },
    { name: "Fresh Milk", cat: 3, desc: "Farm-fresh whole milk" },
    { name: "Tilapia Fish", cat: 4, desc: "Lake-caught tilapia" },
    { name: "Ground Coffee", cat: 6, desc: "Premium Rwandan coffee" },
    { name: "Fresh Ginger", cat: 5, desc: "Aromatic fresh ginger root" },
    { name: "Passion Fruit", cat: 0, desc: "Sweet passion fruits" },
    { name: "Maize Flour", cat: 2, desc: "Fine-ground maize flour" },
    { name: "Cooking Oil", cat: 7, desc: "Vegetable cooking oil" },
    { name: "Green Peppers", cat: 1, desc: "Fresh green bell peppers" },
    { name: "Mangoes", cat: 0, desc: "Juicy ripe mangoes" },
    { name: "Pineapple", cat: 0, desc: "Sweet fresh pineapple" },
    { name: "Goat Meat", cat: 4, desc: "Fresh goat meat" },
  ];

  const createdProductIds: string[] = [];

  for (const prod of productNames) {
    if (createdUserIds.seller.length === 0) break;
    const sellerId = createdUserIds.seller[Math.floor(Math.random() * createdUserIds.seller.length)];
    const catId = categoryIds[prod.cat % categoryIds.length];

    // Check if product already exists
    const { data: existing } = await supabase.from("products").select("id").eq("name", prod.name).limit(1);
    let productId: string;

    if (existing && existing.length > 0) {
      productId = existing[0].id;
    } else {
      const { data: newProd } = await supabase.from("products").insert({
        name: prod.name,
        description: prod.desc,
        category_id: catId,
        created_by: sellerId,
      }).select("id").single();
      if (!newProd) continue;
      productId = newProd.id;
    }
    createdProductIds.push(productId);

    // Create listings in 2-3 random markets
    const numMarkets = 2 + Math.floor(Math.random() * 2);
    const shuffledMarkets = [...marketIds].sort(() => Math.random() - 0.5).slice(0, numMarkets);

    for (const mid of shuffledMarkets) {
      const { data: existingListing } = await supabase.from("product_market_listings").select("id").eq("product_id", productId).eq("market_id", mid).limit(1);
      let listingId: string;

      if (existingListing && existingListing.length > 0) {
        listingId = existingListing[0].id;
      } else {
        const { data: listing } = await supabase.from("product_market_listings").insert({
          product_id: productId,
          market_id: mid,
          seller_id: sellerId,
          status: "active",
        }).select("id").single();
        if (!listing) continue;
        listingId = listing.id;
      }

      // Create variations
      const { data: existingVars } = await supabase.from("product_variations").select("id").eq("listing_id", listingId).limit(1);
      if (!existingVars || existingVars.length === 0) {
        const basePrice = 500 + Math.floor(Math.random() * 4500);
        await supabase.from("product_variations").insert([
          { listing_id: listingId, unit: "kg", quantity: 1, price: basePrice },
          { listing_id: listingId, unit: "kg", quantity: 5, price: Math.round(basePrice * 4.5) },
        ]);
      }
    }
  }
  results.push(`Created/verified ${createdProductIds.length} products with market listings`);

  // Create dummy orders
  const orderStatuses = ["pending_payment", "payment_confirmed", "assigned_to_agent", "shopping", "packed", "in_delivery", "delivered", "buyer_confirmed", "cancelled"];
  let ordersCreated = 0;

  // Check how many orders exist
  const { data: existingOrders } = await supabase.from("orders").select("id");
  const existingCount = existingOrders?.length || 0;
  const targetOrders = 30;

  if (existingCount < targetOrders) {
    const ordersToCreate = targetOrders - existingCount;

    for (let i = 0; i < ordersToCreate; i++) {
      const buyerId = createdUserIds.buyer[Math.floor(Math.random() * createdUserIds.buyer.length)];
      if (!buyerId) continue;

      const marketId = marketIds[Math.floor(Math.random() * marketIds.length)];
      const status = orderStatuses[Math.floor(Math.random() * orderStatuses.length)];
      
      // Pick 1-4 random products for cart snapshot
      const numItems = 1 + Math.floor(Math.random() * 4);
      const cartItems = [];
      const shuffledProducts = [...productNames].sort(() => Math.random() - 0.5).slice(0, numItems);

      let orderTotal = 0;
      for (const sp of shuffledProducts) {
        const qty = 1 + Math.floor(Math.random() * 5);
        const price = 500 + Math.floor(Math.random() * 4500);
        const pid = createdProductIds[productNames.indexOf(sp)] || createdProductIds[0];
        orderTotal += qty * price;
        cartItems.push({
          product_id: pid,
          product_name: sp.name,
          quantity: qty,
          unit_price: price,
          unit: "kg",
          unit_quantity: 1,
          variation_id: `dummy-var-${i}-${sp.name}`,
        });
      }

      const platformFee = Math.round(orderTotal * 0.05);
      const agentCommission = Math.round(orderTotal * 0.03);
      const transportFee = 1500 + Math.floor(Math.random() * 1000);

      const agentId = createdUserIds.agent.length > 0 ? createdUserIds.agent[Math.floor(Math.random() * createdUserIds.agent.length)] : null;

      // Random date in last 90 days
      const daysAgo = Math.floor(Math.random() * 90);
      const orderDate = new Date();
      orderDate.setDate(orderDate.getDate() - daysAgo);

      await supabase.from("orders").insert({
        user_id: buyerId,
        market_id: marketId,
        status,
        total: orderTotal,
        platform_fee: platformFee,
        agent_commission: agentCommission,
        transport_fee: transportFee,
        cart_snapshot: cartItems,
        assigned_agent_id: ["assigned_to_agent", "shopping", "packed", "in_delivery", "delivered", "buyer_confirmed"].includes(status) ? agentId : null,
        created_at: orderDate.toISOString(),
        delivery_address: `Street ${Math.floor(Math.random() * 100)}, Kigali`,
        delivery_distance_km: 1 + Math.round(Math.random() * 15),
      });
      ordersCreated++;
    }
  }
  results.push(`Created ${ordersCreated} orders (total: ${existingCount + ordersCreated})`);

  return new Response(JSON.stringify({ success: true, results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

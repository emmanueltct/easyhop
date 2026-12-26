import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import SellerImageUpload, { type UploadedImage } from "@/components/seller/SellerImageUpload";

type Mode = { id: string; name: string; description: string; image_url: string | null; active: boolean; legacy_default: boolean };
type ProductTransportRule = { variation_id: string; can_share_main: boolean; separate_quantity_threshold: number | null; separate_weight_threshold_kg: number | null; secondary_mode_id: string | null; requires_own_vehicle: boolean; can_share_secondary: boolean; compatibility_group: string | null };
type ProductQuantityRule = { id: string; variation_id: string; product_id: string; market_id: string | null; scope: "variation" | "market_product" | "global_product"; unit: string; min_quantity: number; max_quantity: number | null; can_share_main: boolean; requires_dedicated_transport: boolean; compatibility_group: string | null; active: boolean; admin_description: string };
type QuantityRangeRule = { id: string; market_id: string | null; mode_id: string; unit: string; display_unit: string; min_quantity: number; max_quantity: number | null; fixed_fee: number; active: boolean };
type DistanceRangeRule = { id: string; market_id: string | null; mode_id: string; min_distance_km: number; max_distance_km: number | null; fee_per_km: number; active: boolean };
type UnitCapacity = { id: string; mode_id: string; market_id: string | null; unit: string; max_quantity: number };
type VariationShippingChoice = { id: string; unit: string; quantity: number; option_title: string | null; product_market_listings?: { product_id?: string; market_id?: string; products?: { name?: string } | null } | null };
type ShippingProfile = { variation_id: string; weight_kg_per_unit: number | null; volume_liters_per_unit: number | null; handling_fee: number; handling_category: string | null };
type Pricing = {
  id: string; mode_id: string; market_id: string | null; delivery_mode: string;
  base_fee: number; base_distance_km: number; distance_fee_per_km: number;
  weight_fee_per_kg: number; volume_fee_per_liter: number; max_weight_kg: number | null;
  max_volume_liters: number | null; free_delivery_threshold: number; active: boolean;
  minimum_delivery_fee: number; maximum_delivery_fee: number | null; handling_fee: number; per_trip_fee: number; allow_multiple_trips: boolean;
  quantity_pricing_strategy: string; primary_quantity_unit: string;
};
type Form = {
  delivery_mode: string; base_fee: number | null; base_distance_km: number | null;
  distance_fee_per_km: number | null; weight_fee_per_kg: number | null; volume_fee_per_liter: number | null;
  max_weight_kg: number | null; max_volume_liters: number | null; free_delivery_threshold: number | null;
  active: boolean; quantity_pricing_strategy: string; primary_quantity_unit: string;
};
const blankForm: Form = {
  delivery_mode: "calculated", base_fee: null, base_distance_km: null,
  distance_fee_per_km: null, weight_fee_per_kg: null, volume_fee_per_liter: null,
  max_weight_kg: null, max_volume_liters: null, free_delivery_threshold: null,
  active: true,
  quantity_pricing_strategy: "legacy", primary_quantity_unit: "kg",
};
const numericFields: (keyof Form)[] = ["base_fee", "base_distance_km", "distance_fee_per_km", "weight_fee_per_kg", "volume_fee_per_liter", "max_weight_kg", "max_volume_liters", "free_delivery_threshold"];
const integerFields: (keyof Form)[] = ["base_fee", "distance_fee_per_km", "weight_fee_per_kg", "volume_fee_per_liter", "free_delivery_threshold"];
const supportedQuantityUnits = ["kg", "g", "liter", "ml", "bunch", "piece", "tray", "pack", "bag"];
const normalizeQuantityUnit = (unit: string) => {
  const key = unit.trim().toLowerCase();
  if (["kg", "kilogram", "kilograms", "g", "gram", "grams"].includes(key)) return "kg";
  if (["l", "liter", "liters", "litre", "litres", "ml", "milliliter", "milliliters", "millilitre", "millilitres"].includes(key)) return "liter";
  if (["piece", "pieces", "pc", "pcs", "each"].includes(key)) return "piece";
  if (["bunch", "bunches"].includes(key)) return "bunch";
  if (["pack", "packs"].includes(key)) return "pack";
  if (["bag", "bags"].includes(key)) return "bag";
  if (["tray", "trays"].includes(key)) return "tray";
  return key;
};
const quantityUnitFactor = (unit: string) => {
  const normalized = unit.trim().toLowerCase();
  return ["g", "gram", "grams", "ml", "milliliter", "milliliters", "millilitre", "millilitres"].includes(normalized) ? 0.001 : 1;
};
const quantityForDisplayUnit = (quantity: number, unit: string) => quantity / quantityUnitFactor(unit);
const weightUnits = ["kg", "kilogram", "kilograms", "g", "gram", "grams"];
const volumeUnits = ["l", "liter", "liters", "litre", "litres", "ml", "milliliter", "milliliters", "millilitre", "millilitres"];

export default function AdminTransportModes({ onDefaultPricingChange }: { onDefaultPricingChange: (value: { delivery_mode: string; base_fee: number; base_distance_km: number; distance_fee_per_km: number; free_delivery_threshold: number }) => void }) {
  const [modes, setModes] = useState<Mode[]>([]);
  const [pricing, setPricing] = useState<Pricing[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [modeName, setModeName] = useState("");
  const [modeDescription, setModeDescription] = useState("");
  const [modeImage, setModeImage] = useState<UploadedImage | null>(null);
  const [modeActive, setModeActive] = useState(true);
  const [modeDialogOpen, setModeDialogOpen] = useState(false);
  const [editingMode, setEditingMode] = useState<Mode | null>(null);
  const [editPricing, setEditPricing] = useState<Pricing | null>(null);
  const [form, setForm] = useState<Form>(blankForm);
  const [scopeMode, setScopeMode] = useState("");
  const [scopeMarket, setScopeMarket] = useState("");
  const [saving, setSaving] = useState(false);
  const [shippingVariations, setShippingVariations] = useState<{ id: string; unit: string; quantity: number; productId: string; marketId: string | null; label: string }[]>([]);
  const [shippingProfiles, setShippingProfiles] = useState<ShippingProfile[]>([]);
  const [shippingDraft, setShippingDraft] = useState({ weight: "", volume: "" });
  const [transportRules, setTransportRules] = useState<ProductTransportRule[]>([]);
  const [eligibleTransportModes, setEligibleTransportModes] = useState<{ variation_id: string; mode_id: string }[]>([]);
  const [productQuantityRules, setProductQuantityRules] = useState<ProductQuantityRule[]>([]);
  const [productQuantityRuleModes, setProductQuantityRuleModes] = useState<{ rule_id: string; mode_id: string }[]>([]);
  const [quantityRuleDraft, setQuantityRuleDraft] = useState({ id: "", min: "0", max: "", shared: true, dedicated: false, active: true, description: "", compatibility: "", modeIds: [] as string[], scope: "market_product" as "variation" | "market_product" | "global_product", marketId: "" });
  const [selectedVariation, setSelectedVariation] = useState("");
  const [productQuantityRuleSearch, setProductQuantityRuleSearch] = useState("");
  const [transportRuleForm, setTransportRuleForm] = useState({ canShareMain: true, quantityThreshold: "", weightThreshold: "", modeId: "", eligibleModeIds: [] as string[], ownVehicle: false, shareSecondary: true, compatibility: "" });
  const [quantityRules, setQuantityRules] = useState<QuantityRangeRule[]>([]);
  const [distanceRules, setDistanceRules] = useState<DistanceRangeRule[]>([]);
  const [unitCapacities, setUnitCapacities] = useState<UnitCapacity[]>([]);
  const [capacityDraft, setCapacityDraft] = useState<Record<string, string>>({});
  const [capacityUnitDraft, setCapacityUnitDraft] = useState("");
  const [ruleForm, setRuleForm] = useState({ id: "", market_id: "", mode_id: "", unit: "kg", min_quantity: "0", max_quantity: "", fixed_fee: "0", active: true });
  const [distanceForm, setDistanceForm] = useState({ id: "", market_id: "", mode_id: "", min_distance_km: "0", max_distance_km: "", fee_per_km: "0", active: true, previousRangeId: "" });
  const selectedShippingVariation = shippingVariations.find(item => item.id === selectedVariation);
  const selectedShippingProfile = shippingProfiles.find(profile => profile.variation_id === selectedVariation);
  const visibleProductQuantityRules = productQuantityRules.filter(rule => {
    const variation = shippingVariations.find(item => item.id === rule.variation_id);
    const marketName = rule.scope === "global_product" ? "global product" : rule.scope === "market_product"
      ? markets.find(market => market.id === rule.market_id)?.name || "market unavailable"
      : `${markets.find(market => market.id === variation?.marketId)?.name || "market unavailable"} variation only`;
    const search = productQuantityRuleSearch.trim().toLowerCase();
    return !search || `${variation?.label || ""} ${marketName} ${rule.unit} ${rule.admin_description || ""}`.toLowerCase().includes(search);
  });
  const quantityRuleMarket = quantityRuleDraft.scope === "global_product" ? null : quantityRuleDraft.scope === "market_product" ? quantityRuleDraft.marketId : selectedShippingVariation?.marketId || null;
  const eligibleModesForScope = (scope: ProductQuantityRule["scope"], marketId: string) => {
    const market = scope === "global_product" ? null : scope === "market_product" ? marketId : selectedShippingVariation?.marketId || null;
    return modes.filter(mode => mode.active && pricing.some(price => price.mode_id === mode.id && price.active
      && (scope === "global_product" ? price.market_id === null : market ? price.market_id === market || price.market_id === null : price.market_id === null)));
  };
  const eligibleModesForSelectedMarket = eligibleModesForScope(quantityRuleDraft.scope, quantityRuleDraft.marketId);
  const changeQuantityRuleScope = (scope: ProductQuantityRule["scope"], marketId: string) => {
    const allowedIds = new Set(eligibleModesForScope(scope, marketId).map(mode => mode.id));
    setQuantityRuleDraft(draft => ({
      ...draft,
      scope,
      marketId,
      modeIds: draft.modeIds.filter(id => allowedIds.has(id)),
    }));
  };
  const changeQuantityRuleMarket = (marketId: string) => {
    const allowedIds = new Set(eligibleModesForScope(quantityRuleDraft.scope, marketId).map(mode => mode.id));
    setQuantityRuleDraft(draft => ({ ...draft, marketId, modeIds: draft.modeIds.filter(id => allowedIds.has(id)) }));
  };
  const quantityUnits = [...new Set([
    ...supportedQuantityUnits,
    ...shippingVariations.map(item => normalizeQuantityUnit(item.unit)).filter(Boolean),
    ...quantityRules.map(item => normalizeQuantityUnit(item.unit)).filter(Boolean),
    ...productQuantityRules.map(item => normalizeQuantityUnit(item.unit)).filter(Boolean),
    ...unitCapacities.map(item => normalizeQuantityUnit(item.unit)).filter(Boolean),
  ])].sort();
  const sellingUnit = selectedShippingVariation?.unit.trim().toLowerCase() || "";
  const canUseWeightThreshold = ["kg", "kilogram", "kilograms", "g", "gram", "grams"].includes(sellingUnit);
  const scopeVariations = shippingVariations.filter(item => !scopeMarket || item.marketId === scopeMarket);
  const variationsWithoutWeight = scopeVariations.filter(item => !weightUnits.includes(item.unit.trim().toLowerCase())
    && shippingProfiles.find(profile => profile.variation_id === item.id)?.weight_kg_per_unit == null);
  const variationsWithoutVolume = scopeVariations.filter(item => !volumeUnits.includes(item.unit.trim().toLowerCase())
    && shippingProfiles.find(profile => profile.variation_id === item.id)?.volume_liters_per_unit == null);

  const load = async () => {
    const [{ data: modeData, error: modeError }, { data: priceData, error: priceError }, { data: marketData }] = await Promise.all([
      supabase.from("transport_modes").select("*").order("name"),
      supabase.from("transport_mode_pricing").select("*"),
      supabase.from("markets").select("id,name").order("name"),
    ]);
    if (modeError || priceError) { toast.error("Could not load transport configuration"); return; }
    setModes((modeData || []) as Mode[]); setPricing((priceData || []) as Pricing[]);
    setMarkets((marketData || []) as { id: string; name: string }[]);
    const [{ data: variations }, { data: shippingProfilesData, error: shippingProfilesError }, { data: rangeRules }, { data: distanceRangeRules, error: distanceError }, { data: productRules, error: productRulesError }, { data: eligibleModes, error: eligibleModesError }, { data: quantityRulesData, error: quantityRulesError }, { data: quantityRuleModesData, error: quantityRuleModesError }, { data: capacitiesData, error: capacitiesError }] = await Promise.all([
      supabase.from("product_variations").select("id,unit,quantity,option_title,product_market_listings!inner(product_id,market_id,products!inner(name))"),
      supabase.from("product_shipping_profiles").select("variation_id,weight_kg_per_unit,volume_liters_per_unit,handling_fee,handling_category"),
      supabase.from("transport_quantity_range_rules").select("*").order("unit").order("min_quantity"),
      supabase.from("transport_distance_range_rules").select("*").order("min_distance_km"),
      supabase.from("product_transport_rules").select("*"),
      supabase.from("product_transport_rule_eligible_modes").select("variation_id,mode_id"),
      supabase.from("product_transport_quantity_rules").select("*").order("min_quantity"),
      supabase.from("product_transport_quantity_rule_modes").select("rule_id,mode_id"),
      supabase.from("transport_mode_unit_capacities").select("id,mode_id,market_id,unit,max_quantity"),
    ]);
    if (shippingProfilesError || distanceError || productRulesError || eligibleModesError || quantityRulesError || quantityRuleModesError || capacitiesError) { toast.error("Could not load transport rules"); return; }
    setShippingVariations(((variations || []) as unknown as VariationShippingChoice[]).map(v => ({
      id: v.id, unit: v.unit, quantity: v.quantity, productId: v.product_market_listings?.product_id || "", marketId: v.product_market_listings?.market_id || null,
      label: `${v.product_market_listings?.products?.name || "Product"} · ${v.option_title || `${v.quantity} ${v.unit}`} · ${(marketData || []).find(market => market.id === v.product_market_listings?.market_id)?.name || "Market"} (${v.id.slice(0, 8)})`,
    })));
    setShippingProfiles((shippingProfilesData || []) as ShippingProfile[]);
    setQuantityRules((rangeRules || []) as QuantityRangeRule[]);
    setTransportRules((productRules || []) as ProductTransportRule[]);
    setEligibleTransportModes(eligibleModes || []);
    setProductQuantityRules((quantityRulesData || []) as ProductQuantityRule[]);
    setProductQuantityRuleModes(quantityRuleModesData || []);
    setDistanceRules((distanceRangeRules || []) as DistanceRangeRule[]);
    setUnitCapacities((capacitiesData || []) as UnitCapacity[]);
  };
  useEffect(() => { void load(); }, []);

  const openNewMode = () => { setEditingMode(null); setModeName(""); setModeDescription(""); setModeImage(null); setModeActive(true); setForm(blankForm); setEditPricing(null); setModeDialogOpen(true); };
  const saveMode = async () => {
    const name = modeName.trim();
    if (!name) { toast.error("Enter a transport mode name"); return; }
    if (editingMode) {
      const { error } = await supabase.from("transport_modes").update({ name, description: modeDescription.trim(), image_url: modeImage?.url || null, active: modeActive }).eq("id", editingMode.id);
      if (error) { toast.error(error.message); return; }
    } else {
      const { data, error } = await supabase.from("transport_modes").insert({ name, description: modeDescription.trim(), image_url: modeImage?.url || null, active: modeActive }).select("id").single();
      if (error || !data) { toast.error(error?.message || "Could not create mode"); return; }
    }
    toast.success(editingMode ? "Transport mode updated" : "Transport mode created");
    setEditingMode(null); setModeDialogOpen(false); await load();
  };

  const openPricing = (mode: Mode, row?: Pricing) => {
    setScopeMode(mode.id); setScopeMarket(row?.market_id || ""); setEditPricing(row || null);
    const scopedCapacities = unitCapacities.filter(capacity => capacity.mode_id === mode.id && capacity.market_id === (row?.market_id || null));
    const capacityValues: Record<string, string> = {};
    scopedCapacities.forEach(capacity => {
      const unit = normalizeQuantityUnit(capacity.unit);
      if (!(unit in capacityValues) || capacity.unit === unit) capacityValues[unit] = String(capacity.max_quantity);
    });
    setCapacityDraft(capacityValues);
    setCapacityUnitDraft("");
    setForm(row ? {
      delivery_mode: row.delivery_mode, base_fee: row.base_fee, base_distance_km: row.base_distance_km,
      distance_fee_per_km: row.distance_fee_per_km, weight_fee_per_kg: row.weight_fee_per_kg,
      volume_fee_per_liter: row.volume_fee_per_liter, max_weight_kg: row.max_weight_kg,
      max_volume_liters: row.max_volume_liters, free_delivery_threshold: row.free_delivery_threshold,
      active: row.active,
      quantity_pricing_strategy: "sum_unit_ranges", primary_quantity_unit: row.primary_quantity_unit,
    } : blankForm);
  };
  const openMarketPricing = (mode: Mode) => {
    const market = markets.find(item => !pricing.some(row => row.mode_id === mode.id && row.market_id === item.id));
    if (!market) { toast.error("Every market already has a price for this transport mode"); return; }
    openPricing(mode);
    setScopeMarket(market.id);
    const capacityValues: Record<string, string> = {};
    unitCapacities.filter(capacity => capacity.mode_id === mode.id && capacity.market_id === market.id).forEach(capacity => {
      const unit = normalizeQuantityUnit(capacity.unit);
      if (!(unit in capacityValues) || capacity.unit === unit) capacityValues[unit] = String(capacity.max_quantity);
    });
    setCapacityDraft(capacityValues);
  };
  const savePricing = async () => {
    if (!scopeMode) return;
    if (numericFields.some(k => form[k] !== null && (!Number.isFinite(Number(form[k])) || Number(form[k]) < 0))) {
      toast.error("Transport prices and limits must be valid non-negative numbers"); return;
    }
    if (form.delivery_mode === "calculated" && form.base_fee === null) {
      toast.error("Enter the base delivery fee"); return;
    }
    if (integerFields.some(k => !Number.isInteger(Number(form[k])) || Number(form[k]) > 100_000_000)
      || Number(form.base_distance_km) > 1_000_000
      || (form.max_weight_kg !== null && (form.max_weight_kg <= 0 || form.max_weight_kg > 1_000_000))
      || (form.max_volume_liters !== null && (form.max_volume_liters <= 0 || form.max_volume_liters > 1_000_000))
      ) {
      toast.error("Fees must be whole RWF amounts; distances and capacities must be within supported limits"); return;
    }
    if (Object.values(capacityDraft).some(value => value.trim() !== "" && (!Number.isFinite(Number(value)) || Number(value) <= 0 || Number(value) > 1_000_000))) {
      toast.error("Unit capacities must be greater than zero and at most 1,000,000"); return;
    }
    setSaving(true);
    const pricingValues = {
      delivery_mode: form.delivery_mode,
      base_fee: Number(form.base_fee), base_distance_km: Number(form.base_distance_km),
      distance_fee_per_km: Number(form.distance_fee_per_km), weight_fee_per_kg: Number(form.weight_fee_per_kg),
      volume_fee_per_liter: Number(form.volume_fee_per_liter), max_weight_kg: null,
      max_volume_liters: null, free_delivery_threshold: Number(form.free_delivery_threshold),
      active: form.active,
      quantity_pricing_strategy: "sum_unit_ranges", primary_quantity_unit: form.primary_quantity_unit.trim(),
    };
    const payload = { ...pricingValues, mode_id: scopeMode, market_id: scopeMarket || null };
    const { data: existing, error: lookupError } = await (scopeMarket
      ? supabase.from("transport_mode_pricing").select("id").eq("mode_id", scopeMode).eq("market_id", scopeMarket)
      : supabase.from("transport_mode_pricing").select("id").eq("mode_id", scopeMode).is("market_id", null)).maybeSingle();
    if (lookupError) { setSaving(false); toast.error(lookupError.message); return; }
    const result = existing
      ? await supabase.from("transport_mode_pricing").update(payload).eq("id", existing.id)
      : await supabase.from("transport_mode_pricing").insert(payload);
    if (result.error) { setSaving(false); toast.error(result.error.message); return; }
    const capacitiesByUnit = new Map<string, number>();
    Object.entries(capacityDraft)
      .filter(([, value]) => value.trim() !== "")
      .forEach(([unit, value]) => capacitiesByUnit.set(normalizeQuantityUnit(unit), Number(value)));
    const capacities = [...capacitiesByUnit].map(([unit, max_quantity]) => ({ unit, max_quantity }));
    const { error: capacityError } = await supabase.rpc("save_transport_mode_unit_capacities", {
      p_mode_id: scopeMode, p_market_id: scopeMarket || null, p_capacities: capacities,
    });
    if (capacityError) { setSaving(false); toast.error(`Pricing saved, but unit capacities could not be saved: ${capacityError.message}`); return; }
    setSaving(false);
    if (!scopeMarket && modes.find(mode => mode.id === scopeMode)?.legacy_default) {
      onDefaultPricingChange({ delivery_mode: form.delivery_mode, base_fee: Number(form.base_fee), base_distance_km: Number(form.base_distance_km), distance_fee_per_km: Number(form.distance_fee_per_km), free_delivery_threshold: Number(form.free_delivery_threshold) });
    }
    toast.success("Transport pricing saved"); setScopeMode(""); setEditPricing(null); await load();
  };
  const changeActive = async (mode: Mode, active: boolean) => {
    const { error } = await supabase.from("transport_modes").update({ active }).eq("id", mode.id);
    if (error) toast.error(error.message); else { toast.success(active ? "Mode activated" : "Mode deactivated"); await load(); }
  };

  const selectShippingVariation = (variationId: string) => {
    setSelectedVariation(variationId);
    const rule = transportRules.find(item => item.variation_id === variationId);
    const configuredModes = eligibleTransportModes.filter(item => item.variation_id === variationId).map(item => item.mode_id);
    const modeId = rule?.secondary_mode_id || "";
    const profile = shippingProfiles.find(item => item.variation_id === variationId);
    setShippingDraft({
      weight: profile?.weight_kg_per_unit != null ? String(profile.weight_kg_per_unit) : "",
      volume: profile?.volume_liters_per_unit != null ? String(profile.volume_liters_per_unit) : "",
    });
    setTransportRuleForm({ canShareMain: rule?.can_share_main ?? true, quantityThreshold: rule?.separate_quantity_threshold?.toString() || "", weightThreshold: rule?.separate_weight_threshold_kg?.toString() || "", modeId, eligibleModeIds: configuredModes.length ? configuredModes : modeId ? [modeId] : [], ownVehicle: rule?.requires_own_vehicle ?? false, shareSecondary: rule?.can_share_secondary ?? true, compatibility: rule?.compatibility_group || "" });
  };
  const saveProductTransportRule = async () => {
    if (!selectedVariation) { toast.error("Select a product variation"); return; }
    const quantity = transportRuleForm.quantityThreshold === "" ? null : Number(transportRuleForm.quantityThreshold);
    const weight = transportRuleForm.weightThreshold === "" ? null : Number(transportRuleForm.weightThreshold);
    if ((quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) || (weight !== null && (!Number.isFinite(weight) || weight < 0)) || ((transportRuleForm.ownVehicle || !transportRuleForm.canShareMain) && !transportRuleForm.modeId)) { toast.error("Enter valid thresholds and select a suitable secondary mode"); return; }
    const eligibleIds = [...new Set([transportRuleForm.modeId, ...transportRuleForm.eligibleModeIds].filter(Boolean))];
    const { error } = await supabase.rpc("save_product_transport_rule", {
      p_variation_id: selectedVariation,
      p_can_share_main: transportRuleForm.canShareMain,
      p_quantity_threshold: quantity,
      p_weight_threshold_kg: weight,
      p_secondary_mode_id: transportRuleForm.modeId || null,
      p_requires_own_vehicle: transportRuleForm.ownVehicle,
      p_can_share_secondary: transportRuleForm.shareSecondary,
      p_compatibility_group: transportRuleForm.compatibility.trim() || null,
      p_eligible_mode_ids: eligibleIds,
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Product transport rule saved"); await load(); selectShippingVariation(selectedVariation);
  };
  const saveShippingMeasurement = async () => {
    if (!selectedVariation) { toast.error("Select a product variation"); return; }
    const weightText = shippingDraft.weight.trim();
    const volumeText = shippingDraft.volume.trim();
    const weight = weightText === "" ? null : Number(weightText);
    const volume = volumeText === "" ? null : Number(volumeText);
    if ((weight !== null && (!Number.isFinite(weight) || weight < 0)) || (volume !== null && (!Number.isFinite(volume) || volume < 0))) {
      toast.error("Enter valid weight and volume measurements");
      return;
    }
    if (weight === null && volume === null) {
      toast.error("Enter a weight or volume measurement first");
      return;
    }
    const existing = shippingProfiles.find(profile => profile.variation_id === selectedVariation);
    const profile = {
      variation_id: selectedVariation,
      weight_kg_per_unit: weight,
      volume_liters_per_unit: volume,
      handling_fee: existing?.handling_fee ?? 0,
      handling_category: existing?.handling_category ?? null,
    };
    const { error } = await supabase.from("product_shipping_profiles").upsert(profile, { onConflict: "variation_id" });
    if (error) { toast.error(error.message); return; }
    toast.success("Shipping measurements saved");
    await load();
  };
  const removeShippingMeasurement = async () => {
    if (!selectedVariation) { toast.error("Select a product variation"); return; }
    const { error } = await supabase.from("product_shipping_profiles").delete().eq("variation_id", selectedVariation);
    if (error) { toast.error(error.message); return; }
    setShippingDraft({ weight: "", volume: "" });
    toast.success("Shipping measurements removed");
    await load();
  };
  const resetQuantityRuleDraft = (variationId = selectedVariation) => setQuantityRuleDraft({ id: "", min: "0", max: "", shared: true, dedicated: false, active: true, description: "", compatibility: "", modeIds: [], scope: "market_product", marketId: shippingVariations.find(item => item.id === variationId)?.marketId || "" });
  const editProductQuantityRule = (rule?: ProductQuantityRule) => {
    if (!rule) { resetQuantityRuleDraft(); return; }
    setQuantityRuleDraft({ id: rule.id, min: String(rule.min_quantity), max: rule.max_quantity == null ? "" : String(rule.max_quantity), shared: rule.can_share_main, dedicated: rule.requires_dedicated_transport, active: rule.active, description: rule.admin_description || "", compatibility: rule.compatibility_group || "", modeIds: productQuantityRuleModes.filter(item => item.rule_id === rule.id).map(item => item.mode_id), scope: rule.scope, marketId: rule.market_id || "" });
  };
  const saveProductQuantityRule = async () => {
    const variation = selectedShippingVariation;
    if (!variation) { toast.error("Choose a product variation first"); return; }
    const min = Number(quantityRuleDraft.min);
    const max = quantityRuleDraft.max.trim() ? Number(quantityRuleDraft.max) : null;
    if (!Number.isFinite(min) || min < 0 || (max !== null && (!Number.isFinite(max) || max <= min))) { toast.error("Enter a valid range. Minimum is exclusive (except zero); maximum is inclusive."); return; }
    if ((quantityRuleDraft.dedicated || !quantityRuleDraft.shared) && quantityRuleDraft.modeIds.length === 0) { toast.error("Select at least one active transport model when main transport sharing is disabled"); return; }
    if (quantityRuleDraft.modeIds.some(id => !eligibleModesForSelectedMarket.some(mode => mode.id === id))) { toast.error("One or more selected models are inactive or lack an active price for this rule scope. Select an eligible model to continue."); return; }
    if (quantityRuleDraft.dedicated && quantityRuleDraft.shared) { toast.error("A dedicated-transport range cannot share the main vehicle"); return; }
    const sameScope = (rule: ProductQuantityRule) => rule.scope === quantityRuleDraft.scope
      && rule.product_id === variation.productId
      && (quantityRuleDraft.scope === "variation" ? rule.variation_id === variation.id : quantityRuleDraft.scope === "market_product" ? rule.market_id === quantityRuleDraft.marketId : true)
      && rule.unit.trim().toLowerCase() === variation.unit.trim().toLowerCase();
    const collision = productQuantityRules.find(rule => sameScope(rule) && rule.active && rule.id !== quantityRuleDraft.id && quantityRuleDraft.active && (max === null || rule.min_quantity < max || (min === 0 && rule.min_quantity === 0)) && (rule.max_quantity === null || min < rule.max_quantity || (rule.min_quantity === 0 && min === 0)));
    if (collision) { toast.error("This quantity range overlaps another active range for the selected product and scope"); return; }
    if (quantityRuleDraft.scope === "market_product" && !quantityRuleDraft.marketId) { toast.error("Choose a market for this product rule"); return; }
    const { error } = await supabase.rpc("save_product_transport_quantity_rule_scoped", {
      p_rule_id: quantityRuleDraft.id || null, p_variation_id: variation.id, p_unit: variation.unit.trim(),
      p_min_quantity: min, p_max_quantity: max, p_can_share_main: quantityRuleDraft.shared,
      p_requires_dedicated: quantityRuleDraft.dedicated || !quantityRuleDraft.shared, p_compatibility_group: quantityRuleDraft.compatibility.trim() || null,
      p_active: quantityRuleDraft.active, p_admin_description: quantityRuleDraft.description.trim(), p_mode_ids: quantityRuleDraft.modeIds,
      p_scope: quantityRuleDraft.scope, p_market_id: quantityRuleDraft.scope === "global_product" ? null : quantityRuleDraft.scope === "market_product" ? quantityRuleDraft.marketId : variation.marketId,
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Product quantity transport rule saved"); resetQuantityRuleDraft(); await load();
  };
  const removeProductQuantityRule = async (rule: ProductQuantityRule) => {
    if (!window.confirm("Delete this product transport rule? It will apply to new quotes only; confirmed orders keep their saved charges.")) return;
    const { error } = await supabase.from("product_transport_quantity_rules").delete().eq("id", rule.id);
    if (error) toast.error(error.message); else { toast.success("Product transport rule removed"); await load(); }
  };
  const setProductQuantityRuleActive = async (rule: ProductQuantityRule, active: boolean) => {
    const { error } = await supabase.from("product_transport_quantity_rules").update({ active }).eq("id", rule.id);
    if (error) toast.error(error.message); else { toast.success(active ? "Rule enabled" : "Rule disabled"); await load(); }
  };
  const editQuantityRule = (rule?: QuantityRangeRule) => setRuleForm(rule ? {
    id: rule.id, market_id: rule.market_id || "", mode_id: rule.mode_id, unit: rule.display_unit || rule.unit,
    min_quantity: String(quantityForDisplayUnit(rule.min_quantity, rule.display_unit || rule.unit)),
    max_quantity: rule.max_quantity == null ? "" : String(quantityForDisplayUnit(rule.max_quantity, rule.display_unit || rule.unit)),
    fixed_fee: String(rule.fixed_fee), active: rule.active,
  } : { id: "", market_id: "", mode_id: modes[0]?.id || "", unit: "kg", min_quantity: "0", max_quantity: "", fixed_fee: "0", active: true });
  const saveQuantityRule = async () => {
    const min = Number(ruleForm.min_quantity);
    const max = ruleForm.max_quantity === "" ? null : Number(ruleForm.max_quantity);
    const fee = Number(ruleForm.fixed_fee);
    if (!ruleForm.mode_id || !ruleForm.unit.trim() || !Number.isFinite(min) || min < 0
      || (max !== null && (!Number.isFinite(max) || max < min)) || !Number.isInteger(fee) || fee < 0 || fee > 100_000_000) {
      toast.error("Enter a mode, unit, a non-overlapping inclusive range, and whole RWF fee"); return;
    }
    const payload = { mode_id: ruleForm.mode_id, market_id: ruleForm.market_id || null, unit: ruleForm.unit.trim(), display_unit: ruleForm.unit.trim(), min_quantity: min, max_quantity: max, fixed_fee: fee, active: ruleForm.active };
    const { error } = ruleForm.id
      ? await supabase.from("transport_quantity_range_rules").update(payload).eq("id", ruleForm.id)
      : await supabase.from("transport_quantity_range_rules").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success("Quantity range saved"); editQuantityRule(); await load();
  };
  const deleteQuantityRule = async (id: string) => {
    const { error } = await supabase.from("transport_quantity_range_rules").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Quantity range removed"); await load(); }
  };
  const editDistanceRule = (rule?: DistanceRangeRule) => setDistanceForm(rule ? {
    id: rule.id, market_id: rule.market_id || "", mode_id: rule.mode_id,
    min_distance_km: String(rule.min_distance_km), max_distance_km: rule.max_distance_km == null ? "" : String(rule.max_distance_km),
    fee_per_km: String(rule.fee_per_km), active: rule.active, previousRangeId: "",
  } : { id: "", market_id: "", mode_id: "", min_distance_km: "0", max_distance_km: "", fee_per_km: "0", active: true, previousRangeId: "" });
  const addDistanceRange = () => {
    const scoped = distanceRules.filter(rule => rule.mode_id === scopeMode && rule.market_id === (scopeMarket || null) && rule.active)
      .sort((a, b) => a.min_distance_km - b.min_distance_km);
    const last = scoped[scoped.length - 1];
    const splitOpenRange = Boolean(last && last.max_distance_km == null);
    setDistanceForm({ id: "", market_id: scopeMarket, mode_id: scopeMode,
      min_distance_km: String(splitOpenRange ? last!.min_distance_km + 1 : last?.max_distance_km ?? 0),
      max_distance_km: "", fee_per_km: "0", active: true, previousRangeId: splitOpenRange ? last!.id : "" });
  };
  const saveDistanceRule = async () => {
    const min = Number(distanceForm.min_distance_km);
    const max = distanceForm.max_distance_km === "" ? null : Number(distanceForm.max_distance_km);
    const rate = Number(distanceForm.fee_per_km);
    if (!distanceForm.mode_id || !Number.isFinite(min) || min < 0 || min > 1_000_000
      || (max !== null && (!Number.isFinite(max) || max <= min || max > 1_000_000))
      || !Number.isInteger(rate) || rate < 0 || rate > 100_000_000) {
      toast.error("Enter a valid non-overlapping distance range and whole RWF/km rate"); return;
    }
    const scopeRules = distanceRules.filter(rule => rule.id !== distanceForm.id && rule.mode_id === distanceForm.mode_id
      && rule.market_id === (distanceForm.market_id || null) && rule.active)
      .map(rule => rule.id === distanceForm.previousRangeId && distanceForm.active ? { ...rule, max_distance_km: min } : rule);
    const proposed = [...scopeRules, { id: "pending", mode_id: distanceForm.mode_id, market_id: distanceForm.market_id || null,
      min_distance_km: min, max_distance_km: max, fee_per_km: rate, active: distanceForm.active }]
      .filter(rule => rule.active).sort((a, b) => a.min_distance_km - b.min_distance_km);
    if (proposed.length && proposed[0].min_distance_km !== 0) {
      toast.error("The first active distance range must start at 0 km"); return;
    }
    for (let index = 0; index < proposed.length; index++) {
      const current = proposed[index];
      const next = proposed[index + 1];
      if (next && (current.max_distance_km === null || current.max_distance_km !== next.min_distance_km)) {
        toast.error("Distance ranges must meet exactly; fill gaps and remove overlaps before saving"); return;
      }
      if (next && current.fee_per_km < next.fee_per_km) {
        toast.error("The rate per kilometre must stay the same or decrease in longer distance ranges"); return;
      }
    }
    const payload = { mode_id: distanceForm.mode_id, market_id: distanceForm.market_id || null, min_distance_km: min, max_distance_km: max, fee_per_km: rate, active: distanceForm.active };
    if (distanceForm.id) {
      const { error } = await supabase.from("transport_distance_range_rules").update(payload).eq("id", distanceForm.id);
      if (error) { toast.error(error.message); return; }
    } else {
      let cappedPreviousRange = false;
      if (distanceForm.previousRangeId && distanceForm.active) {
        const { data, error } = await supabase.from("transport_distance_range_rules")
          .update({ max_distance_km: min }).eq("id", distanceForm.previousRangeId).is("max_distance_km", null).select("id").maybeSingle();
        if (error || !data) { toast.error(error?.message || "The open range changed. Reload and try again."); await load(); return; }
        cappedPreviousRange = true;
      }
      const { error } = await supabase.from("transport_distance_range_rules").insert(payload);
      if (error) {
        if (cappedPreviousRange) {
          const { error: rollbackError } = await supabase.from("transport_distance_range_rules").update({ max_distance_km: null }).eq("id", distanceForm.previousRangeId).eq("max_distance_km", min);
          if (rollbackError) toast.error(`Could not add the range or restore the previous open range: ${rollbackError.message}`);
        }
        toast.error(error.message); await load(); return;
      }
    }
    toast.success("Distance range saved"); editDistanceRule(); await load();
  };
  const deleteDistanceRule = async (id: string) => {
    const rule = distanceRules.find(item => item.id === id);
    if (rule?.active && distanceRules.some(item => item.active && item.mode_id === rule.mode_id
      && item.market_id === rule.market_id && item.min_distance_km > rule.min_distance_km)) {
      toast.error("This range has later ranges after it. Adjust or deactivate those ranges first to keep distance coverage continuous"); return;
    }
    const { error } = await supabase.from("transport_distance_range_rules").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Distance range removed"); await load(); }
  };

  return <section className="rounded-xl border bg-card p-6 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-medium text-foreground">Section A · Transport modes and distance pricing</h3>
        <p className="text-xs text-muted-foreground">Market prices replace the global default. All amounts are RWF.</p></div>
      <Button onClick={openNewMode}>Add transport mode</Button>
    </div>
    {modes.map(mode => {
      const rows = pricing.filter(p => p.mode_id === mode.id);
      return <div key={mode.id} className="rounded-lg border p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">{mode.image_url && <img src={mode.image_url} alt="" className="h-12 w-12 rounded-md border object-cover" />}<div><div className="font-medium">{mode.name}</div>{mode.description && <div className="max-w-md text-xs text-muted-foreground">{mode.description}</div>}<div className="text-xs text-muted-foreground">{rows.length} pricing scope(s)</div></div></div>
          <div className="flex items-center gap-2"><Switch checked={mode.active} onCheckedChange={v => void changeActive(mode, v)} aria-label={`Activate ${mode.name}`} />
            <Button variant="outline" size="sm" onClick={() => { setEditingMode(mode); setModeName(mode.name); setModeDescription(mode.description || ""); setModeImage(mode.image_url ? { url: mode.image_url, public_id: null } : null); setModeActive(mode.active); setModeDialogOpen(true); }}>Edit model</Button>
          {!rows.some(row => row.market_id === null) && <Button size="sm" variant="outline" onClick={() => openPricing(mode)}>Add global default</Button>}
          {markets.some(market => !rows.some(row => row.market_id === market.id)) && <Button size="sm" onClick={() => openMarketPricing(mode)}>Add market price</Button>}
          {rows.some(row => row.market_id === null) && markets.every(market => rows.some(row => row.market_id === market.id)) && <span className="text-xs text-muted-foreground">All market prices configured</span>}
          </div>
        </div>
        {!mode.active && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">Disabled: customers will not see this transport mode until it is activated.</p>}
        {mode.active && markets.some(market => !rows.some(row => row.active && (row.market_id === market.id || row.market_id === null))) && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">No active market or global price is configured for: {markets.filter(market => !rows.some(row => row.active && (row.market_id === market.id || row.market_id === null))).map(market => market.name).join(", ")}. Customers in these markets will not see this mode.</p>}
        {rows.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
          <span>{row.market_id ? markets.find(m => m.id === row.market_id)?.name || "Market" : "Global default"} · {row.delivery_mode === "negotiable" ? "Paid to driver" : `${row.base_fee.toLocaleString()} RWF base + ${distanceRules.filter(rule => rule.mode_id === mode.id && rule.market_id === row.market_id && rule.active).length} distance range(s)`}</span>
          <Button variant="ghost" size="sm" onClick={() => openPricing(mode, row)}>Edit pricing</Button>
          {!row.active && <p className="basis-full text-xs text-destructive">This pricing scope is disabled, so customers cannot choose this mode for this scope.</p>}
          {mode.active && row.active && (() => {
            const activeRanges = distanceRules.filter(rule => rule.mode_id === mode.id && rule.market_id === row.market_id && rule.active).sort((a, b) => a.min_distance_km - b.min_distance_km);
            const finalRange = activeRanges[activeRanges.length - 1];
            return finalRange?.max_distance_km != null
              ? <p className="basis-full text-xs text-destructive">Distance coverage ends at {finalRange.max_distance_km} km. Longer routes will not be offered until an open-ended final range is added.</p>
              : null;
          })()}
        </div>)}
      </div>;
    })}
    {!modes.length && <p className="text-sm text-muted-foreground">No transport modes configured.</p>}


    <section className="rounded-lg border p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-medium">Section B · Quantity pricing</h4><p className="text-xs text-muted-foreground">Cart totals stay separate by unit. Grams are converted to kilograms and millilitres to litres. Other units, including trays and packages, remain separate. A market rule replaces the global rule for that mode and unit; unmatched totals add no range fee.</p></div><Button onClick={() => editQuantityRule()}>Add quantity range</Button></div>
      {quantityRules.map(rule => { const unit = rule.display_unit || rule.unit; return <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm"><span>{rule.market_id ? markets.find(m => m.id === rule.market_id)?.name || "Market" : "Global"} · {modes.find(m => m.id === rule.mode_id)?.name || "Mode"} · {unit} · {quantityForDisplayUnit(rule.min_quantity, unit)}–{rule.max_quantity == null ? "∞" : quantityForDisplayUnit(rule.max_quantity, unit)} · {rule.fixed_fee.toLocaleString()} RWF {!rule.active && "· inactive"}</span><div><Button size="sm" variant="ghost" onClick={() => editQuantityRule(rule)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => void deleteQuantityRule(rule.id)}>Remove</Button></div></div>; })}
      {ruleForm.mode_id && <div className="grid gap-2 rounded-md bg-muted/30 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><Label>Transport mode</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={ruleForm.mode_id} onChange={e => setRuleForm(f => ({ ...f, mode_id: e.target.value }))}>{modes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        <div><Label>Market scope</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={ruleForm.market_id} onChange={e => setRuleForm(f => ({ ...f, market_id: e.target.value }))}><option value="">Global fallback</option>{markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        <div><Label>Range entry unit</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={ruleForm.unit} onChange={e => setRuleForm(f => ({ ...f, unit: e.target.value }))}><option value="">Choose a unit</option>{quantityUnits.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select><p className="mt-1 text-xs text-muted-foreground">Gram and millilitre ranges are converted to kg and litres before matching cart quantities.</p></div>
        <div className="grid grid-cols-2 gap-2"><div><Label>Minimum (inclusive)</Label><Input type="number" min="0" step="any" value={ruleForm.min_quantity} onChange={e => setRuleForm(f => ({ ...f, min_quantity: e.target.value }))} /></div><div><Label>Maximum (inclusive, optional)</Label><Input type="number" min="0" step="any" value={ruleForm.max_quantity} onChange={e => setRuleForm(f => ({ ...f, max_quantity: e.target.value }))} /></div></div>
        <div><Label>Range fee (RWF)</Label><Input type="number" min="0" step="1" value={ruleForm.fixed_fee} onChange={e => setRuleForm(f => ({ ...f, fixed_fee: e.target.value }))} /></div>
        <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={ruleForm.active} onChange={e => setRuleForm(f => ({ ...f, active: e.target.checked }))} />Active</label>
        <div className="flex items-end gap-2"><Button onClick={() => void saveQuantityRule()}>{ruleForm.id ? "Update range" : "Save range"}</Button>{ruleForm.id && <Button variant="outline" onClick={() => editQuantityRule()}>Cancel edit</Button>}</div>
      </div>}
    </section>

    <section className="rounded-lg border p-4 space-y-3">
      <div><h4 className="font-medium">Section C · Special product transport rules</h4><p className="text-xs text-muted-foreground">Create quantity ranges for a product. Market-specific rules take precedence over matching global rules. Minimums are exclusive (except zero); maximums are inclusive, so exactly 5 kg remains in a 0–5 kg range.</p><p className="text-xs text-muted-foreground">Set distance pricing with the transport distance ranges above. Existing saved pricing settings are preserved.</p></div>
      <div><Label>Product variation</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={selectedVariation} onChange={e => { selectShippingVariation(e.target.value); resetQuantityRuleDraft(e.target.value); }}><option value="">Choose a variation</option>{shippingVariations.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</select></div>
      <div className="space-y-2 rounded-md border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h5 className="text-sm font-medium">Saved product rules</h5><Input className="w-full sm:max-w-xs" value={productQuantityRuleSearch} onChange={e => setProductQuantityRuleSearch(e.target.value)} placeholder="Search product, variation, or market" aria-label="Search product transport rules" /></div>
        {visibleProductQuantityRules.length === 0 ? <p className="text-sm text-muted-foreground">{productQuantityRules.length ? "No product rules match your search." : "No product quantity rules have been saved."}</p> : <div className="max-h-72 space-y-2 overflow-y-auto">{visibleProductQuantityRules.map(rule => {
          const variation = shippingVariations.find(item => item.id === rule.variation_id);
          const marketName = rule.scope === "global_product" ? "Global product" : rule.scope === "market_product" ? markets.find(market => market.id === rule.market_id)?.name || "Market unavailable" : `${markets.find(market => market.id === variation?.marketId)?.name || "Market unavailable"} · variation only`;
          return <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/30 p-2 text-sm">
            <div className="min-w-0"><div className="font-medium">{variation?.label || `Variation ${rule.variation_id.slice(0, 8)}`}</div><div className="text-xs text-muted-foreground">{marketName} · {rule.min_quantity === 0 ? "From 0" : `Above ${rule.min_quantity}`} to {rule.max_quantity == null ? "no upper limit" : `${rule.max_quantity} ${rule.unit}`}{!rule.active && " · inactive"}</div></div>
            <div className="flex shrink-0 gap-1"><Button size="sm" variant="outline" onClick={() => { selectShippingVariation(rule.variation_id); editProductQuantityRule(rule); document.getElementById("product-quantity-rule-editor")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}>Edit</Button><Button size="sm" variant="ghost" onClick={() => void setProductQuantityRuleActive(rule, !rule.active)}>{rule.active ? "Disable" : "Enable"}</Button><Button size="sm" variant="ghost" onClick={() => void removeProductQuantityRule(rule)}>Remove</Button></div>
          </div>;
        })}</div>}
      </div>
      {!selectedVariation && <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">Choose a variation to view and manage its rules.</p>}
      {selectedVariation && <>
        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h5 className="text-sm font-medium">Shipping measurements for this variation</h5>
            <p className="text-xs text-muted-foreground">Add weight and volume for every selling unit, including bunches, trays, pieces, bags, and packs. Weight and volume charges and capacity limits use these measurements.</p>
          </div>
          <div>
            <Label>Weight per sold unit (kg)</Label>
            <Input type="number" min="0" step="any" value={shippingDraft.weight} onChange={e => setShippingDraft(draft => ({ ...draft, weight: e.target.value }))} />
          </div>
          <div>
            <Label>Volume per sold unit (liters)</Label>
            <Input type="number" min="0" step="any" value={shippingDraft.volume} onChange={e => setShippingDraft(draft => ({ ...draft, volume: e.target.value }))} />
          </div>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <Button onClick={() => void saveShippingMeasurement()}>Save measurements</Button>
            {selectedShippingProfile && <Button variant="outline" onClick={() => void removeShippingMeasurement()}>Remove measurements</Button>}
          </div>
        </div>
        <div id="product-quantity-rule-editor" className="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><h5 className="text-sm font-medium">{quantityRuleDraft.id ? "Edit quantity range" : "Add quantity range"} · unit: {selectedShippingVariation?.unit}</h5></div>
          <div><Label>Rule applies to</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={quantityRuleDraft.scope} onChange={e => { const scope = e.target.value as ProductQuantityRule["scope"]; changeQuantityRuleScope(scope, scope === "market_product" ? quantityRuleDraft.marketId || selectedShippingVariation?.marketId || "" : ""); }}><option value="market_product">This product in a market</option><option value="global_product">This product in all markets</option><option value="variation">This variation only (legacy)</option></select></div>
          {quantityRuleDraft.scope === "market_product" && <div><Label>Market</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={quantityRuleDraft.marketId} onChange={e => changeQuantityRuleMarket(e.target.value)}><option value="">Choose a market</option>{markets.map(market => <option key={market.id} value={market.id}>{market.name}</option>)}</select></div>}
          <div><Label>Minimum (exclusive, zero allowed)</Label><Input type="number" min="0" step="any" value={quantityRuleDraft.min} onChange={e => setQuantityRuleDraft(f => ({ ...f, min: e.target.value }))} /></div>
          <div><Label>Maximum (inclusive; blank means open-ended)</Label><Input type="number" min="0" step="any" value={quantityRuleDraft.max} onChange={e => setQuantityRuleDraft(f => ({ ...f, max: e.target.value }))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quantityRuleDraft.shared} onChange={e => setQuantityRuleDraft(f => ({ ...f, shared: e.target.checked, dedicated: e.target.checked ? false : true }))} />May share the main transport</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quantityRuleDraft.dedicated} onChange={e => setQuantityRuleDraft(f => ({ ...f, dedicated: e.target.checked, shared: e.target.checked ? false : true }))} />Requires dedicated transport</label>
          {(quantityRuleDraft.dedicated || !quantityRuleDraft.shared) && <fieldset className="space-y-1 rounded-md border p-3 sm:col-span-2"><legend className="px-1 text-sm font-medium">Buyer-selectable active models with market pricing</legend>{eligibleModesForSelectedMarket.map(mode => <label key={mode.id} className="mr-4 inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={quantityRuleDraft.modeIds.includes(mode.id)} onChange={e => setQuantityRuleDraft(f => ({ ...f, modeIds: e.target.checked ? [...f.modeIds, mode.id] : f.modeIds.filter(id => id !== mode.id) }))} />{mode.name}</label>)}{!eligibleModesForSelectedMarket.length && <p className="text-xs text-destructive">No active mode has an active price for this variation's market.</p>}</fieldset>}
          <div><Label>Compatibility group (optional)</Label><Input maxLength={80} value={quantityRuleDraft.compatibility} onChange={e => setQuantityRuleDraft(f => ({ ...f, compatibility: e.target.value }))} /></div>
          <div><Label>Admin description (optional)</Label><Input maxLength={500} value={quantityRuleDraft.description} onChange={e => setQuantityRuleDraft(f => ({ ...f, description: e.target.value }))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={quantityRuleDraft.active} onChange={e => setQuantityRuleDraft(f => ({ ...f, active: e.target.checked }))} />Active for new quotes</label>
          <div className="flex items-end gap-2"><Button onClick={() => void saveProductQuantityRule()}>{quantityRuleDraft.id ? "Save changes" : "Add range"}</Button>{quantityRuleDraft.id && <Button variant="outline" onClick={() => resetQuantityRuleDraft()}>Cancel</Button>}</div>
        </div>
      </>}
    </section>

    {(editingMode || modeDialogOpen) && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl bg-background p-6 space-y-4 shadow-xl">
        <h4 className="font-semibold">{editingMode ? "Edit transport mode" : "Create transport mode"}</h4>
        <div><Label>Name</Label><Input value={modeName} maxLength={80} onChange={e => setModeName(e.target.value)} /></div>
        <div><Label>Description</Label><textarea className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 text-sm" value={modeDescription} maxLength={240} onChange={e => setModeDescription(e.target.value)} placeholder="Short description shown to buyers" /></div>
        <div><Label>Picture</Label><div className="mt-2"><SellerImageUpload value={modeImage} onChange={setModeImage} hint="Upload a transport model picture. It is saved when you save this model." /></div></div>
        <div className="flex items-center gap-2"><Switch checked={modeActive} onCheckedChange={setModeActive} /><Label>Active</Label></div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setEditingMode(null); setModeDialogOpen(false); setModeName(""); }}>Cancel</Button><Button onClick={() => void saveMode()}>Save</Button></div>
      </div>
    </div>}
    {scopeMode && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-background p-6 space-y-4 shadow-xl">
      <h4 className="font-semibold">{editPricing ? "Edit" : "Add"} transport pricing</h4>
      {!editPricing && <div><Label>Scope</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={scopeMarket} onChange={e => setScopeMarket(e.target.value)}><option value="">Global default</option>{markets.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>}
      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h5 className="font-medium">Transport distance ranges</h5><p className="text-xs text-muted-foreground">Configure continuous kilometre bands and an RWF/km rate for each band. These rates use the delivery distance calculated for the quote.</p></div><Button type="button" size="sm" onClick={addDistanceRange}>Add range</Button></div>
        {distanceRules.filter(rule => rule.mode_id === scopeMode && rule.market_id === (scopeMarket || null)).map(rule => <div key={rule.id} className="flex items-center justify-between gap-2 border-t pt-2 text-sm"><span>{rule.min_distance_km}–{rule.max_distance_km ?? "and above"} km · {rule.fee_per_km.toLocaleString()} RWF/km{!rule.active && " · inactive"}</span><div><Button type="button" size="sm" variant="ghost" onClick={() => editDistanceRule(rule)}>Edit</Button><Button type="button" size="sm" variant="ghost" onClick={() => void deleteDistanceRule(rule.id)}>Remove</Button></div></div>)}
        {distanceForm.mode_id === scopeMode && distanceForm.market_id === scopeMarket && <div className="grid gap-2 border-t pt-3 sm:grid-cols-3">
          {distanceForm.previousRangeId && <p className="text-xs text-muted-foreground sm:col-span-3">Saving this active range will end the current open range at its minimum distance, keeping the ranges continuous.</p>}
          <div><Label>Minimum distance (km)</Label><Input type="number" min="0" step="0.1" value={distanceForm.min_distance_km} onChange={e => setDistanceForm(f => ({ ...f, min_distance_km: e.target.value }))} /></div>
          <div><Label>Maximum distance (exclusive, optional)</Label><Input type="number" min="0" step="0.1" value={distanceForm.max_distance_km} onChange={e => setDistanceForm(f => ({ ...f, max_distance_km: e.target.value }))} /></div>
          <div><Label>Rate per kilometre (RWF)</Label><Input type="number" min="0" step="1" value={distanceForm.fee_per_km} onChange={e => setDistanceForm(f => ({ ...f, fee_per_km: e.target.value }))} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={distanceForm.active} onChange={e => setDistanceForm(f => ({ ...f, active: e.target.checked }))} />Active</label>
          <div className="flex items-end gap-2"><Button type="button" onClick={() => void saveDistanceRule()}>{distanceForm.id ? "Save range" : "Add range"}</Button>{distanceForm.id && <Button type="button" variant="outline" onClick={() => editDistanceRule()}>Cancel</Button>}</div>
        </div>}
      </div>
      <PricingFields form={form} setForm={setForm} quantityUnits={quantityUnits} capacityDraft={capacityDraft} setCapacityDraft={setCapacityDraft} capacityUnitDraft={capacityUnitDraft} setCapacityUnitDraft={setCapacityUnitDraft} variationsWithoutWeight={variationsWithoutWeight} variationsWithoutVolume={variationsWithoutVolume} />
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setScopeMode("")}>Cancel</Button><Button disabled={saving} onClick={() => void savePricing()}>{saving ? "Saving…" : "Save pricing"}</Button></div>
    </div></div>}
  </section>;
}

function PricingFields({ form, setForm, quantityUnits, capacityDraft, setCapacityDraft, capacityUnitDraft, setCapacityUnitDraft, variationsWithoutWeight, variationsWithoutVolume }: {
  form: Form;
  setForm: (fn: (old: Form) => Form) => void;
  quantityUnits: string[];
  capacityDraft: Record<string, string>;
  setCapacityDraft: (fn: (old: Record<string, string>) => Record<string, string>) => void;
  capacityUnitDraft: string;
  setCapacityUnitDraft: (unit: string) => void;
  variationsWithoutWeight: { label: string }[];
  variationsWithoutVolume: { label: string }[];
}) {
  const numberInput = (key: keyof Form, label: string, step = "1") => <div key={key}><Label>{label}</Label><Input type="number" min="0" step={step} value={typeof form[key] === "boolean" ? "" : form[key] ?? ""} onChange={e => setForm(old => ({ ...old, [key]: e.target.value === "" ? null : Number(e.target.value) }))} /></div>;
  return <div className="space-y-3">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e => setForm(old => ({ ...old, active: e.target.checked }))} />Enabled for this pricing scope</label>
    <div><Label>Delivery fee type</Label><select className="mt-1 w-full rounded-md border bg-background p-2" value={form.delivery_mode} onChange={e => setForm(old => ({ ...old, delivery_mode: e.target.value }))}><option value="calculated">Calculated delivery fee</option><option value="negotiable">Negotiable on delivery</option></select></div>
    {form.delivery_mode === "calculated" && numberInput("base_fee", "Base delivery fee (RWF)")}
    {form.delivery_mode === "calculated" && <div className="space-y-3 rounded-lg border p-3">
        <div><Label>Maximum quantity per vehicle by product unit</Label><p className="mb-2 text-xs text-muted-foreground">Add limits for the units you want this vehicle to carry. You can edit or remove each limit later.</p>
          <div className="mb-3 flex flex-wrap gap-2"><select aria-label="Choose unit for vehicle capacity" className="min-w-40 rounded-md border bg-background p-2" value={capacityUnitDraft} onChange={e => setCapacityUnitDraft(e.target.value)}><option value="">Choose a unit</option>{quantityUnits.filter(unit => !(unit in capacityDraft)).map(unit => <option key={unit} value={unit}>{unit}</option>)}</select><Button type="button" variant="outline" disabled={!capacityUnitDraft} onClick={() => { setCapacityDraft(old => ({ ...old, [capacityUnitDraft]: "" })); setCapacityUnitDraft(""); }}>Add unit capacity</Button></div>
          {Object.entries(capacityDraft).length === 0 ? <p className="text-sm text-muted-foreground">No unit capacity limits configured.</p> : <div className="grid gap-3 sm:grid-cols-2">{Object.entries(capacityDraft).map(([unit, value]) => <div key={unit} className="rounded-md border p-3"><div className="mb-2 flex items-center justify-between gap-2"><Label htmlFor={`capacity-${unit}`} className="capitalize">Maximum {unit} per vehicle</Label><Button type="button" variant="ghost" size="sm" onClick={() => setCapacityDraft(old => Object.fromEntries(Object.entries(old).filter(([key]) => key !== unit)))}>Remove</Button></div><Input id={`capacity-${unit}`} type="number" min="0" max="1000000" step="0.01" value={value} onChange={e => setCapacityDraft(old => ({ ...old, [unit]: e.target.value }))} /></div>)}</div>}
        </div>
        {(form.max_weight_kg != null || Number(form.weight_fee_per_kg || 0) > 0) && variationsWithoutWeight.length > 0 && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">Weight rule warning: {variationsWithoutWeight.slice(0, 3).map(item => item.label).join(", ")}{variationsWithoutWeight.length > 3 ? ` and ${variationsWithoutWeight.length - 3} more` : ""} use units that cannot establish weight. A measured weight is required for these variations to use this mode.</p>}
        {(form.max_volume_liters != null || Number(form.volume_fee_per_liter || 0) > 0) && variationsWithoutVolume.length > 0 && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">Volume rule warning: {variationsWithoutVolume.slice(0, 3).map(item => item.label).join(", ")}{variationsWithoutVolume.length > 3 ? ` and ${variationsWithoutVolume.length - 3} more` : ""} use units that cannot establish volume. A measured volume is required for these variations to use this mode.</p>}
    </div>}
  </div>;
}

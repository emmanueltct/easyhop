import {
  Apple, Beef, Carrot, Cookie, CupSoda, Egg, Fish, Leaf, Sprout, Tag, Wheat, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const rules: Array<{ test: RegExp; icon: LucideIcon }> = [
  { test: /beverage|drink|juice|water|soda|tea|coffee/i, icon: CupSoda },
  { test: /dairy|egg|milk|cheese|yogurt/i, icon: Egg },
  { test: /fruit/i, icon: Apple },
  { test: /grain|cereal|flour|rice|maize|corn|bread/i, icon: Wheat },
  { test: /fish|seafood/i, icon: Fish },
  { test: /meat|poultry|beef|chicken/i, icon: Beef },
  { test: /root|tuber|potato|onion|carrot/i, icon: Carrot },
  { test: /snack|biscuit|sweet|candy|chocolate/i, icon: Cookie },
  { test: /spice|herb|seasoning/i, icon: Leaf },
  { test: /vegetable|veg|green/i, icon: Sprout },
];

export function categoryIconFor(name?: string | null): LucideIcon {
  if (name) {
    const match = rules.find((rule) => rule.test.test(name));
    if (match) return match.icon;
  }
  return Tag;
}

const CategoryIcon = ({ name, className }: { name?: string | null; className?: string }) => {
  const Icon = categoryIconFor(name);
  return <Icon className={cn("shrink-0", className)} aria-hidden="true" />;
};

export default CategoryIcon;

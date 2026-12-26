import {
  Apple, Cookie, CupSoda, Egg, Fish, Salad, ShoppingBasket, Sprout, Wheat,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const iconRules: Array<[RegExp, LucideIcon]> = [
  [/fruit/i, Apple],
  [/veg|green|salad/i, Sprout],
  [/dairy|egg|milk/i, Egg],
  [/meat|fish|protein|chicken/i, Fish],
  [/grain|cereal|rice|flour/i, Wheat],
  [/drink|bever|juice|water/i, CupSoda],
  [/snack|bakery|biscuit/i, Cookie],
  [/pantry|spice|oil|sauce/i, Salad],
];

export const getCategoryIcon = (name: string): LucideIcon =>
  iconRules.find(([pattern]) => pattern.test(name))?.[1] || ShoppingBasket;

/**
 * Local food reference.
 *
 * This ships as an offline fallback and as the seed for text/voice parsing. In
 * production `NutritionService` is pointed at a real nutrition database (USDA
 * FoodData Central, Nutritionix, Open Food Facts…) and this table becomes the
 * cache-miss path. Values are per stated portion, rounded the way a label is.
 */

export interface FoodRecord {
  id: string;
  name: string;
  /** Extra search terms; the parser matches these as well as the name. */
  aliases: string[];
  portionLabel: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  tags: FoodTag[];
  /** Ids of lighter stand-ins offered by "find a lighter option". */
  lighterAlternatives?: string[];
}

export type FoodTag =
  | 'protein'
  | 'grain'
  | 'vegetable'
  | 'fruit'
  | 'dairy'
  | 'fat'
  | 'sauce'
  | 'drink'
  | 'snack'
  | 'dessert'
  | 'fast-food'
  | 'breakfast';

export const FOODS: FoodRecord[] = [
  // --- Proteins ------------------------------------------------------------
  { id: 'chicken-breast-grilled', name: 'Grilled chicken breast', aliases: ['grilled chicken', 'chicken breast', 'chicken'], portionLabel: '6 oz', grams: 170, kcal: 280, protein: 52, carbs: 0, fat: 6, tags: ['protein'] },
  { id: 'chicken-thigh', name: 'Chicken thigh', aliases: ['thigh', 'dark meat chicken'], portionLabel: '1 thigh', grams: 130, kcal: 280, protein: 26, carbs: 0, fat: 19, tags: ['protein'], lighterAlternatives: ['chicken-breast-grilled'] },
  { id: 'fried-chicken', name: 'Fried chicken', aliases: ['crispy chicken', 'chicken tenders', 'nuggets'], portionLabel: '3 pieces', grams: 180, kcal: 520, protein: 32, carbs: 26, fat: 32, tags: ['protein', 'fast-food'], lighterAlternatives: ['chicken-breast-grilled'] },
  { id: 'salmon', name: 'Salmon fillet', aliases: ['salmon'], portionLabel: '6 oz', grams: 170, kcal: 350, protein: 39, carbs: 0, fat: 21, tags: ['protein'] },
  { id: 'white-fish', name: 'White fish', aliases: ['cod', 'tilapia', 'halibut'], portionLabel: '6 oz', grams: 170, kcal: 190, protein: 40, carbs: 0, fat: 3, tags: ['protein'] },
  { id: 'shrimp', name: 'Shrimp', aliases: ['prawns'], portionLabel: '6 oz', grams: 170, kcal: 170, protein: 34, carbs: 2, fat: 2, tags: ['protein'] },
  { id: 'steak', name: 'Steak', aliases: ['sirloin', 'ribeye', 'beef'], portionLabel: '8 oz', grams: 225, kcal: 580, protein: 56, carbs: 0, fat: 39, tags: ['protein'], lighterAlternatives: ['chicken-breast-grilled', 'white-fish'] },
  { id: 'ground-beef', name: 'Ground beef', aliases: ['mince', 'hamburger meat'], portionLabel: '4 oz', grams: 113, kcal: 290, protein: 24, carbs: 0, fat: 21, tags: ['protein'], lighterAlternatives: ['ground-turkey'] },
  { id: 'ground-turkey', name: 'Ground turkey', aliases: ['turkey mince'], portionLabel: '4 oz', grams: 113, kcal: 170, protein: 24, carbs: 0, fat: 8, tags: ['protein'] },
  { id: 'pork-chop', name: 'Pork chop', aliases: ['pork'], portionLabel: '6 oz', grams: 170, kcal: 380, protein: 44, carbs: 0, fat: 22, tags: ['protein'] },
  { id: 'bacon', name: 'Bacon', aliases: ['streaky bacon'], portionLabel: '3 slices', grams: 34, kcal: 160, protein: 12, carbs: 0, fat: 12, tags: ['protein', 'breakfast'], lighterAlternatives: ['turkey-bacon'] },
  { id: 'turkey-bacon', name: 'Turkey bacon', aliases: [], portionLabel: '3 slices', grams: 34, kcal: 90, protein: 9, carbs: 1, fat: 6, tags: ['protein', 'breakfast'] },
  { id: 'egg', name: 'Egg', aliases: ['eggs', 'boiled egg', 'fried egg'], portionLabel: '1 large egg', grams: 50, kcal: 78, protein: 6, carbs: 1, fat: 5, tags: ['protein', 'breakfast'] },
  { id: 'egg-whites', name: 'Egg whites', aliases: ['white omelette'], portionLabel: '3 whites', grams: 100, kcal: 51, protein: 11, carbs: 1, fat: 0, tags: ['protein', 'breakfast'] },
  { id: 'tofu', name: 'Tofu', aliases: ['bean curd'], portionLabel: '5 oz', grams: 140, kcal: 160, protein: 17, carbs: 4, fat: 9, tags: ['protein'] },
  { id: 'black-beans', name: 'Black beans', aliases: ['beans', 'frijoles'], portionLabel: '1 cup', grams: 172, kcal: 227, protein: 15, carbs: 41, fat: 1, tags: ['protein'] },
  { id: 'lentils', name: 'Lentils', aliases: ['dal', 'daal'], portionLabel: '1 cup', grams: 198, kcal: 230, protein: 18, carbs: 40, fat: 1, tags: ['protein'] },
  { id: 'protein-shake', name: 'Protein shake', aliases: ['whey shake', 'protein powder'], portionLabel: '1 scoop + water', grams: 350, kcal: 130, protein: 25, carbs: 4, fat: 2, tags: ['protein', 'drink'] },

  // --- Grains & starches ---------------------------------------------------
  { id: 'white-rice', name: 'White rice', aliases: ['rice', 'steamed rice', 'jasmine rice'], portionLabel: '1 cup cooked', grams: 158, kcal: 205, protein: 4, carbs: 45, fat: 0, tags: ['grain'], lighterAlternatives: ['cauliflower-rice'] },
  { id: 'brown-rice', name: 'Brown rice', aliases: [], portionLabel: '1 cup cooked', grams: 195, kcal: 216, protein: 5, carbs: 45, fat: 2, tags: ['grain'] },
  { id: 'cauliflower-rice', name: 'Cauliflower rice', aliases: ['riced cauliflower'], portionLabel: '1 cup', grams: 107, kcal: 27, protein: 2, carbs: 5, fat: 0, tags: ['vegetable'] },
  { id: 'pasta', name: 'Pasta', aliases: ['spaghetti', 'penne', 'noodles', 'fettuccine'], portionLabel: '1.5 cups cooked', grams: 210, kcal: 320, protein: 12, carbs: 63, fat: 2, tags: ['grain'] },
  { id: 'bread-slice', name: 'Bread', aliases: ['toast', 'slice of bread'], portionLabel: '1 slice', grams: 40, kcal: 100, protein: 4, carbs: 18, fat: 1, tags: ['grain'] },
  { id: 'bagel', name: 'Bagel', aliases: [], portionLabel: '1 bagel', grams: 105, kcal: 290, protein: 11, carbs: 56, fat: 2, tags: ['grain', 'breakfast'], lighterAlternatives: ['bread-slice'] },
  { id: 'tortilla', name: 'Flour tortilla', aliases: ['wrap', 'tortilla'], portionLabel: '1 large', grams: 72, kcal: 220, protein: 6, carbs: 36, fat: 6, tags: ['grain'] },
  { id: 'potato', name: 'Baked potato', aliases: ['potato'], portionLabel: '1 medium', grams: 173, kcal: 160, protein: 4, carbs: 37, fat: 0, tags: ['grain', 'vegetable'] },
  { id: 'sweet-potato', name: 'Sweet potato', aliases: ['yam'], portionLabel: '1 medium', grams: 150, kcal: 130, protein: 2, carbs: 30, fat: 0, tags: ['vegetable'] },
  { id: 'french-fries', name: 'French fries', aliases: ['fries', 'chips'], portionLabel: 'medium serving', grams: 117, kcal: 420, protein: 5, carbs: 54, fat: 20, tags: ['fast-food'], lighterAlternatives: ['side-salad', 'sweet-potato'] },
  { id: 'quinoa', name: 'Quinoa', aliases: [], portionLabel: '1 cup cooked', grams: 185, kcal: 222, protein: 8, carbs: 39, fat: 4, tags: ['grain'] },
  { id: 'oatmeal', name: 'Oatmeal', aliases: ['porridge', 'oats'], portionLabel: '1 cup cooked', grams: 234, kcal: 160, protein: 6, carbs: 27, fat: 3, tags: ['grain', 'breakfast'] },
  { id: 'granola', name: 'Granola', aliases: ['muesli'], portionLabel: '1/2 cup', grams: 55, kcal: 250, protein: 6, carbs: 36, fat: 10, tags: ['grain', 'breakfast'] },
  { id: 'cereal', name: 'Breakfast cereal', aliases: ['cornflakes', 'cheerios'], portionLabel: '1 cup + milk', grams: 240, kcal: 220, protein: 9, carbs: 40, fat: 3, tags: ['grain', 'breakfast'] },
  { id: 'naan', name: 'Naan', aliases: ['flatbread', 'pita'], portionLabel: '1 piece', grams: 90, kcal: 260, protein: 9, carbs: 45, fat: 5, tags: ['grain'] },

  // --- Composed meals ------------------------------------------------------
  { id: 'burrito', name: 'Burrito', aliases: ['chipotle burrito'], portionLabel: '1 burrito', grams: 400, kcal: 850, protein: 38, carbs: 100, fat: 32, tags: ['fast-food'], lighterAlternatives: ['burrito-bowl'] },
  { id: 'burrito-bowl', name: 'Burrito bowl', aliases: ['chipotle bowl', 'rice bowl'], portionLabel: '1 bowl', grams: 450, kcal: 620, protein: 40, carbs: 65, fat: 22, tags: ['fast-food'] },
  { id: 'cheeseburger', name: 'Cheeseburger', aliases: ['burger', 'hamburger'], portionLabel: '1 burger', grams: 220, kcal: 620, protein: 32, carbs: 42, fat: 34, tags: ['fast-food'], lighterAlternatives: ['grilled-chicken-sandwich'] },
  { id: 'grilled-chicken-sandwich', name: 'Grilled chicken sandwich', aliases: ['chicken sandwich'], portionLabel: '1 sandwich', grams: 210, kcal: 400, protein: 34, carbs: 44, fat: 9, tags: ['fast-food'] },
  { id: 'pizza-slice', name: 'Pizza', aliases: ['pizza slice', 'pepperoni pizza'], portionLabel: '1 slice', grams: 110, kcal: 285, protein: 12, carbs: 36, fat: 10, tags: ['fast-food'] },
  { id: 'sushi-roll', name: 'Sushi roll', aliases: ['maki', 'california roll'], portionLabel: '6 pieces', grams: 170, kcal: 290, protein: 9, carbs: 44, fat: 7, tags: ['fast-food'] },
  { id: 'pad-thai', name: 'Pad thai', aliases: ['thai noodles'], portionLabel: '1 plate', grams: 400, kcal: 850, protein: 30, carbs: 100, fat: 33, tags: ['fast-food'] },
  { id: 'caesar-salad', name: 'Caesar salad', aliases: [], portionLabel: '1 bowl', grams: 250, kcal: 470, protein: 12, carbs: 18, fat: 39, tags: ['vegetable'], lighterAlternatives: ['side-salad'] },
  { id: 'side-salad', name: 'Side salad', aliases: ['green salad', 'garden salad'], portionLabel: '1 bowl', grams: 150, kcal: 60, protein: 2, carbs: 8, fat: 2, tags: ['vegetable'] },
  { id: 'chicken-curry', name: 'Chicken curry', aliases: ['curry', 'tikka masala'], portionLabel: '1 cup', grams: 300, kcal: 440, protein: 30, carbs: 16, fat: 28, tags: ['protein'] },
  { id: 'ramen', name: 'Ramen', aliases: ['noodle soup'], portionLabel: '1 bowl', grams: 500, kcal: 600, protein: 26, carbs: 72, fat: 22, tags: ['fast-food'] },
  { id: 'sandwich-deli', name: 'Deli sandwich', aliases: ['sub', 'hoagie', 'turkey sandwich'], portionLabel: '6 inch', grams: 230, kcal: 430, protein: 25, carbs: 50, fat: 14, tags: ['fast-food'] },
  { id: 'poke-bowl', name: 'Poke bowl', aliases: ['poke'], portionLabel: '1 bowl', grams: 400, kcal: 550, protein: 34, carbs: 62, fat: 16, tags: ['fast-food'] },
  { id: 'stir-fry', name: 'Vegetable stir fry', aliases: ['stir fry'], portionLabel: '1 plate', grams: 350, kcal: 320, protein: 14, carbs: 38, fat: 12, tags: ['vegetable'] },

  // --- Vegetables & fruit --------------------------------------------------
  { id: 'broccoli', name: 'Broccoli', aliases: ['steamed broccoli'], portionLabel: '1 cup', grams: 91, kcal: 31, protein: 3, carbs: 6, fat: 0, tags: ['vegetable'] },
  { id: 'mixed-vegetables', name: 'Mixed vegetables', aliases: ['veggies', 'vegetables'], portionLabel: '1 cup', grams: 150, kcal: 80, protein: 4, carbs: 15, fat: 1, tags: ['vegetable'] },
  { id: 'avocado', name: 'Avocado', aliases: ['guacamole'], portionLabel: '1/2 avocado', grams: 100, kcal: 160, protein: 2, carbs: 9, fat: 15, tags: ['fat'] },
  { id: 'banana', name: 'Banana', aliases: [], portionLabel: '1 medium', grams: 118, kcal: 105, protein: 1, carbs: 27, fat: 0, tags: ['fruit'] },
  { id: 'apple', name: 'Apple', aliases: [], portionLabel: '1 medium', grams: 182, kcal: 95, protein: 0, carbs: 25, fat: 0, tags: ['fruit'] },
  { id: 'berries', name: 'Mixed berries', aliases: ['blueberries', 'strawberries', 'raspberries'], portionLabel: '1 cup', grams: 145, kcal: 70, protein: 1, carbs: 17, fat: 0, tags: ['fruit'] },
  { id: 'orange', name: 'Orange', aliases: ['mandarin'], portionLabel: '1 medium', grams: 131, kcal: 62, protein: 1, carbs: 15, fat: 0, tags: ['fruit'] },
  { id: 'grapes', name: 'Grapes', aliases: [], portionLabel: '1 cup', grams: 151, kcal: 104, protein: 1, carbs: 27, fat: 0, tags: ['fruit'] },

  // --- Dairy & fats --------------------------------------------------------
  { id: 'greek-yogurt', name: 'Greek yogurt', aliases: ['yogurt', 'yoghurt'], portionLabel: '1 cup plain', grams: 245, kcal: 150, protein: 25, carbs: 9, fat: 4, tags: ['dairy', 'protein'] },
  { id: 'cheddar', name: 'Cheddar cheese', aliases: ['cheese'], portionLabel: '1 oz', grams: 28, kcal: 115, protein: 7, carbs: 0, fat: 9, tags: ['dairy', 'fat'] },
  { id: 'milk', name: 'Milk', aliases: ['whole milk', 'skim milk'], portionLabel: '1 cup', grams: 244, kcal: 120, protein: 8, carbs: 12, fat: 5, tags: ['dairy', 'drink'] },
  { id: 'butter', name: 'Butter', aliases: [], portionLabel: '1 tbsp', grams: 14, kcal: 102, protein: 0, carbs: 0, fat: 12, tags: ['fat'] },
  { id: 'olive-oil', name: 'Olive oil', aliases: ['oil'], portionLabel: '1 tbsp', grams: 14, kcal: 119, protein: 0, carbs: 0, fat: 14, tags: ['fat'] },
  { id: 'peanut-butter', name: 'Peanut butter', aliases: ['pb'], portionLabel: '2 tbsp', grams: 32, kcal: 190, protein: 8, carbs: 7, fat: 16, tags: ['fat'] },
  { id: 'almonds', name: 'Almonds', aliases: ['nuts'], portionLabel: '1 oz', grams: 28, kcal: 164, protein: 6, carbs: 6, fat: 14, tags: ['fat', 'snack'] },

  // --- Sauces & extras -----------------------------------------------------
  { id: 'creamy-sauce', name: 'Creamy sauce', aliases: ['sauce', 'aioli', 'ranch', 'dressing'], portionLabel: '2 tbsp', grams: 30, kcal: 90, protein: 1, carbs: 3, fat: 9, tags: ['sauce'] },
  { id: 'tomato-sauce', name: 'Tomato sauce', aliases: ['marinara', 'pasta sauce'], portionLabel: '1/2 cup', grams: 125, kcal: 70, protein: 2, carbs: 12, fat: 2, tags: ['sauce'] },
  { id: 'soy-sauce', name: 'Soy sauce', aliases: [], portionLabel: '1 tbsp', grams: 16, kcal: 10, protein: 1, carbs: 1, fat: 0, tags: ['sauce'] },
  { id: 'ketchup', name: 'Ketchup', aliases: [], portionLabel: '2 tbsp', grams: 34, kcal: 40, protein: 0, carbs: 10, fat: 0, tags: ['sauce'] },
  { id: 'mayo', name: 'Mayonnaise', aliases: ['mayo'], portionLabel: '1 tbsp', grams: 14, kcal: 94, protein: 0, carbs: 0, fat: 10, tags: ['sauce', 'fat'] },
  { id: 'hot-sauce', name: 'Hot sauce', aliases: ['sriracha'], portionLabel: '1 tbsp', grams: 15, kcal: 5, protein: 0, carbs: 1, fat: 0, tags: ['sauce'] },

  // --- Drinks --------------------------------------------------------------
  { id: 'black-coffee', name: 'Black coffee', aliases: ['coffee', 'americano'], portionLabel: '1 cup', grams: 240, kcal: 5, protein: 0, carbs: 0, fat: 0, tags: ['drink'] },
  { id: 'latte', name: 'Latte', aliases: ['flat white', 'cappuccino'], portionLabel: '12 oz', grams: 355, kcal: 190, protein: 12, carbs: 18, fat: 7, tags: ['drink'], lighterAlternatives: ['black-coffee'] },
  { id: 'soda', name: 'Soda', aliases: ['coke', 'pepsi', 'soft drink'], portionLabel: '12 oz can', grams: 355, kcal: 140, protein: 0, carbs: 39, fat: 0, tags: ['drink'], lighterAlternatives: ['diet-soda'] },
  { id: 'diet-soda', name: 'Diet soda', aliases: ['zero sugar'], portionLabel: '12 oz can', grams: 355, kcal: 0, protein: 0, carbs: 0, fat: 0, tags: ['drink'] },
  { id: 'orange-juice', name: 'Orange juice', aliases: ['oj', 'juice'], portionLabel: '1 cup', grams: 248, kcal: 112, protein: 2, carbs: 26, fat: 0, tags: ['drink'] },
  { id: 'beer', name: 'Beer', aliases: ['lager', 'ipa'], portionLabel: '12 oz', grams: 355, kcal: 155, protein: 2, carbs: 13, fat: 0, tags: ['drink'] },
  { id: 'wine', name: 'Wine', aliases: ['red wine', 'white wine'], portionLabel: '5 oz glass', grams: 148, kcal: 125, protein: 0, carbs: 4, fat: 0, tags: ['drink'] },
  { id: 'smoothie', name: 'Fruit smoothie', aliases: ['smoothie'], portionLabel: '16 oz', grams: 470, kcal: 320, protein: 6, carbs: 68, fat: 3, tags: ['drink'] },

  // --- Snacks & desserts ---------------------------------------------------
  { id: 'potato-chips', name: 'Potato chips', aliases: ['crisps'], portionLabel: '1 oz bag', grams: 28, kcal: 155, protein: 2, carbs: 15, fat: 10, tags: ['snack'] },
  { id: 'chocolate-bar', name: 'Chocolate bar', aliases: ['chocolate', 'candy bar'], portionLabel: '1 bar', grams: 45, kcal: 240, protein: 3, carbs: 26, fat: 13, tags: ['dessert', 'snack'] },
  { id: 'cookie', name: 'Cookie', aliases: ['biscuit'], portionLabel: '1 large', grams: 45, kcal: 200, protein: 2, carbs: 28, fat: 9, tags: ['dessert'] },
  { id: 'ice-cream', name: 'Ice cream', aliases: ['gelato'], portionLabel: '1/2 cup', grams: 66, kcal: 210, protein: 4, carbs: 24, fat: 11, tags: ['dessert'] },
  { id: 'protein-bar', name: 'Protein bar', aliases: ['energy bar'], portionLabel: '1 bar', grams: 60, kcal: 210, protein: 20, carbs: 22, fat: 7, tags: ['snack'] },
  { id: 'popcorn', name: 'Popcorn', aliases: [], portionLabel: '3 cups popped', grams: 24, kcal: 95, protein: 3, carbs: 19, fat: 1, tags: ['snack'] },
  { id: 'donut', name: 'Donut', aliases: ['doughnut'], portionLabel: '1 glazed', grams: 60, kcal: 260, protein: 3, carbs: 31, fat: 14, tags: ['dessert', 'breakfast'] },
  { id: 'croissant', name: 'Croissant', aliases: [], portionLabel: '1 medium', grams: 57, kcal: 230, protein: 5, carbs: 26, fat: 12, tags: ['breakfast'] },
  { id: 'brownie', name: 'Brownie', aliases: [], portionLabel: '1 square', grams: 60, kcal: 250, protein: 3, carbs: 33, fat: 12, tags: ['dessert'] },
];

export const FOOD_BY_ID = new Map(FOODS.map((f) => [f.id, f]));

export function findFood(id: string): FoodRecord | undefined {
  return FOOD_BY_ID.get(id);
}

/** Lighter stand-ins: explicit mappings first, then same-tag lower-calorie foods. */
export function lighterOptionsFor(food: FoodRecord, limit = 3): FoodRecord[] {
  const explicit = (food.lighterAlternatives ?? [])
    .map((id) => FOOD_BY_ID.get(id))
    .filter((f): f is FoodRecord => Boolean(f));

  if (explicit.length >= limit) return explicit.slice(0, limit);

  const sameCategory = FOODS.filter(
    (f) =>
      f.id !== food.id &&
      !explicit.some((e) => e.id === f.id) &&
      f.tags.some((t) => food.tags.includes(t)) &&
      f.kcal < food.kcal * 0.75,
  ).sort((a, b) => b.kcal - a.kcal);

  return [...explicit, ...sameCategory].slice(0, limit);
}

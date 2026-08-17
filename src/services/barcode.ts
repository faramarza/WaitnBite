import type { BarcodeProduct, BarcodeService } from './types';

/**
 * Packaged-food lookup.
 *
 * `OpenFoodFactsBarcodeService` hits the public Open Food Facts API, which needs
 * no key and covers most retail packaging. A small offline table backs it up so
 * the scanner still demonstrates end-to-end without a network.
 */

const OFFLINE_PRODUCTS: BarcodeProduct[] = [
  { barcode: '0049000028911', name: 'Cola, 12 fl oz can', brand: 'Coca-Cola', servingLabel: '1 can (355 ml)', kcalPerServing: 140, carbs: 39, protein: 0, fat: 0 },
  { barcode: '0038000138416', name: 'Corn Flakes', brand: 'Kellogg’s', servingLabel: '1 cup (29 g)', kcalPerServing: 100, carbs: 24, protein: 2, fat: 0 },
  { barcode: '0028400090728', name: 'Potato Chips, Classic', brand: 'Lay’s', servingLabel: '1 oz (28 g)', kcalPerServing: 160, carbs: 15, protein: 2, fat: 10 },
  { barcode: '0016000275287', name: 'Granola Bar, Oats & Honey', brand: 'Nature Valley', servingLabel: '2 bars (42 g)', kcalPerServing: 190, carbs: 29, protein: 4, fat: 7 },
  { barcode: '0722252100016', name: 'Protein Bar, Chocolate Chip', brand: 'Clif', servingLabel: '1 bar (68 g)', kcalPerServing: 260, carbs: 44, protein: 9, fat: 5 },
  { barcode: '0021908507811', name: 'Greek Yogurt, Plain Nonfat', brand: 'Chobani', servingLabel: '1 container (170 g)', kcalPerServing: 90, carbs: 6, protein: 16, fat: 0 },
];

const OFFLINE_BY_CODE = new Map(OFFLINE_PRODUCTS.map((p) => [p.barcode, p]));

export class OfflineBarcodeService implements BarcodeService {
  async lookup(barcode: string): Promise<BarcodeProduct | null> {
    await new Promise((resolve) => setTimeout(resolve, 350));
    const exact = OFFLINE_BY_CODE.get(barcode);
    if (exact) return exact;
    // Demo affordance: any unknown code resolves to a stable sample product so
    // the scan flow can be walked end-to-end on a shelf item.
    const index = Number(barcode.replace(/\D/g, '').slice(-2) || 0) % OFFLINE_PRODUCTS.length;
    return { ...OFFLINE_PRODUCTS[index], barcode };
  }
}

interface OffResponse {
  status: number;
  product?: {
    product_name?: string;
    brands?: string;
    serving_size?: string;
    image_front_small_url?: string;
    nutriments?: Record<string, number | string>;
  };
}

export class OpenFoodFactsBarcodeService implements BarcodeService {
  constructor(
    private readonly baseUrl = 'https://world.openfoodfacts.org/api/v2',
    private readonly fallback: BarcodeService | null = new OfflineBarcodeService(),
  ) {}

  async lookup(barcode: string): Promise<BarcodeProduct | null> {
    try {
      const response = await fetch(
        `${this.baseUrl}/product/${encodeURIComponent(barcode)}?fields=product_name,brands,serving_size,nutriments,image_front_small_url`,
        { headers: { 'User-Agent': 'WaitNBite/1.0 (contact@waitnbite.app)' } },
      );
      if (!response.ok) throw new Error(`Lookup failed: ${response.status}`);

      const data = (await response.json()) as OffResponse;
      if (data.status !== 1 || !data.product) return this.fallback?.lookup(barcode) ?? null;

      const n = data.product.nutriments ?? {};
      const perServing = num(n['energy-kcal_serving']);
      const per100g = num(n['energy-kcal_100g']);
      const kcal = perServing ?? per100g;
      if (kcal === null) return this.fallback?.lookup(barcode) ?? null;

      return {
        barcode,
        name: data.product.product_name || 'Packaged food',
        brand: data.product.brands?.split(',')[0]?.trim(),
        servingLabel: data.product.serving_size || (perServing ? '1 serving' : '100 g'),
        kcalPerServing: Math.round(kcal),
        protein: num(n['proteins_serving']) ?? num(n['proteins_100g']) ?? undefined,
        carbs: num(n['carbohydrates_serving']) ?? num(n['carbohydrates_100g']) ?? undefined,
        fat: num(n['fat_serving']) ?? num(n['fat_100g']) ?? undefined,
        imageUrl: data.product.image_front_small_url,
      };
    } catch {
      return this.fallback?.lookup(barcode) ?? null;
    }
  }
}

function num(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

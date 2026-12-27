/**
 * Shape of a theme as returned by Shopify's admin themes.json endpoint (fields we use).
 */
interface ShopifyThemeResponse {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
  role: 'main' | 'unpublished';
}
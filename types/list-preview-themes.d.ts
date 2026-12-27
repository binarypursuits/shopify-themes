interface ListPreviewThemesMessage {
  type: 'LIST_PREVIEW_THEMES';
  handle: string; // the myshopify subdomain
}

interface ListPreviewThemesResponse {
  ok: boolean;
  error?: string;
  themes: ShopifyTheme[];
}
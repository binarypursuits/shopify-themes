interface SessionState {
  active_store: string;
  show_store_form: boolean;
  /** Handle of the store the form is editing; '' when it adds a new store. */
  editing_store: string;
  show_help_page: boolean;
  loading: boolean;
  error_message: string;
  combo_open: boolean;
  combo_active: number;
  search: string;
  current_index: number;
  per_page: number;
  themes: ShopifyTheme[];
}
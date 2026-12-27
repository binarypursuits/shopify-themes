interface SettingsState {
  intro_screen: boolean;
  theme: 'light' | 'dark';
  store_handles: string[];
  domain_mappings: Record<string, string>;
}
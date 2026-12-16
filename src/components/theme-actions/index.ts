import styles from './index.css';
import html from './index.html';

class PreviewThemeActions extends HTMLElement {
  public static get observedAttributes() {
    return ['data-preview-theme-id', 'data-store-handle', 'data-theme-name'];
  }

  declare readonly dataset: {
    /**
     * The ID associated with a Shopify preview theme
     */
    previewThemeId: string;

    /**
     * The store handle associated with a Shopify store
     * 
     * @example "my-online-store"
     */
    storeHandle: string;

    /**
     * The theme's display name, used in the buttons' accessible names
     */
    themeName?: string;
  };

  private onClickBound = this.onClick.bind(this);

  public connectedCallback() {
    const shadowRoot = this.initializeShadowRoot();

    shadowRoot.addEventListener('click', this.onClickBound);
    this.renderLabels();
  }

  public disconnectedCallback() {
    const shadowRoot = this.initializeShadowRoot();
    shadowRoot.removeEventListener('click', this.onClickBound);
  }

  public attributeChangedCallback(_name: string, _oldValue: string, _newValue: string) {
    this.initializeShadowRoot();
    this.renderLabels();
  }

  /**
   * Every row has the same four icon buttons, so name the theme in each accessible name
   * ("Copy preview link for Summer Sale") to tell the rows apart for screen reader users.
   */
  private renderLabels() {
    const shadowRoot = this.initializeShadowRoot();
    const name = this.dataset.themeName;
    for (const button of shadowRoot.querySelectorAll<HTMLButtonElement>('button')) {
      const base = button.title;
      button.setAttribute('aria-label', name ? `${base} for ${name}` : base);
    }
  }

  private initializeShadowRoot(): ShadowRoot {
    if (this.shadowRoot) {
      return this.shadowRoot;
    }

    const shadowRoot = this.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `<style>${styles}</style>${html}`;
    return shadowRoot;
  }

  private onClick(event: Event) {
    const element = (event.target as Element).closest('button');
    if (element) {
      const action = element.getAttribute('id');
      const actionEvent = new CustomEvent('preview-theme-action', {
        bubbles: true,
        composed: true,
        detail: {
          store_handle: this.dataset.storeHandle,
          preview_theme_id: this.dataset.previewThemeId,
          action
        }
      });
      this.dispatchEvent(actionEvent);
    }
  }
}

interface PreviewThemeActionEventDetail {
  store_handle: string;
  preview_theme_id: string;
  action: 'copy' | 'new' | 'current' | 'incognito';
}

declare global {
  interface GlobalEventHandlersEventMap {
    'preview-theme-action': CustomEvent<PreviewThemeActionEventDetail>;
  }

  interface HTMLElementTagNameMap {
    'preview-theme-actions': PreviewThemeActions;
  }
}

if (!customElements.get('preview-theme-actions')) {
  customElements.define('preview-theme-actions', PreviewThemeActions);
}
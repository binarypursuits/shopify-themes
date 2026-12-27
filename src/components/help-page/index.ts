import styles from './index.css';
import html from './index.html';

class HelpPage extends HTMLElement {
  public static get observedAttributes() {
    return ['data-show', 'data-mode'];
  }
  declare readonly dataset: {
    mode: 'help' | 'welcome';
    show: 'true' | 'false';
  };

  private listenersInitialized = false;
  private onCloseClickBound = this.onCloseClick.bind(this);

  public connectedCallback() {
    this.initializeShadowRoot();
    this.render();
  }

  public attributeChangedCallback(_name: string, oldValue: string, newValue: string) {
    this.initializeShadowRoot();
    if (this.isConnected && oldValue !== newValue) {
      this.render();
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

  private onCloseClick(_event: Event) {
    const event = new CustomEvent<HelpPageClosedEventDetail>('help-page-close', {
      bubbles: true,
      composed: true
    });

    this.dispatchEvent(event);
  }

  private render() {
    const shadowRoot = this.initializeShadowRoot();
    if (!this.listenersInitialized) {
      const themeToggleEl = shadowRoot.querySelector('#close');
      themeToggleEl?.addEventListener('click', this.onCloseClickBound);
      const backButtonEl = shadowRoot.querySelector('#back');
      backButtonEl?.addEventListener('click', this.onCloseClickBound);
      this.listenersInitialized = true;
    }

    // Dialog semantics live on the host. A labelled-by reference can't point into the shadow root,
    // so the name is set directly, matching the visible heading for the current mode.
    this.setAttribute('role', 'dialog');
    this.setAttribute('aria-modal', 'true');
    this.setAttribute('aria-label', this.dataset.mode ===
      'help' ?
      'How to set up Binary Pursuits Shopify Preview Theme Viewer' :
      'Welcome to Binary Pursuits Shopify Preview Theme Viewer');
    this.setAttribute('aria-hidden', this.dataset.show === 'true' ? 'false' : 'true');
  }
}

interface HelpPageClosedEventDetail {
  store_handle?: string;
  custom_domain?: string;
}

declare global {
  interface GlobalEventHandlersEventMap {
    'help-page-close': CustomEvent<HelpPageClosedEventDetail>;
  }

  interface HTMLElementTagNameMap {
    'help-page': HelpPage;
  }
}

if (!customElements.get('help-page')) {
  customElements.define('help-page', HelpPage);
}

import styles from './index.css';
import html from './index.html';

class ExtensionActions extends HTMLElement {
  public static get observedAttributes() {
    return ['data-theme', 'data-can-refresh'];
  }

  declare readonly dataset: {
    /**
     * Whether there is an active store whose themes can be reloaded
     */
    canRefresh: 'true' | 'false';

    /**
     * Represents the currently applied theme style
     */
    theme: 'dark' | 'light';
  };

  private listenersInitialized = false;
  private onThemeToggleClickBound = this.onThemeToggleClick.bind(this);
  private onThemeRefreshClickBound = this.onThemeRefreshClick.bind(this);
  private onHelpViewClickBound = this.onHelpViewClick.bind(this);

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

  private onThemeToggleClick(_event: Event) {
    const newTheme = this.dataset.theme === 'dark' ? 'light' : 'dark';
    const toggleEvent = new CustomEvent<ThemeToggleEventDetail>('theme-toggled', {
      bubbles: true,
      composed: true,
      detail: {
        theme: newTheme
      }
    });

    this.dispatchEvent(toggleEvent);
  }

  private onThemeRefreshClick(_event: Event) {
    const refreshEvent = new CustomEvent<ThemeToggleEventDetail>('theme-refresh', {
      bubbles: true,
      composed: true
    });

    this.dispatchEvent(refreshEvent);
  }

  private onHelpViewClick(_event: Event) {
    const event = new CustomEvent<ThemeToggleEventDetail>('help-page-open', {
      bubbles: true,
      composed: true
    });

    this.dispatchEvent(event);
  }

  private render() {
    console.log('render');
    const shadowRoot = this.initializeShadowRoot();
    const themeRefreshEl = shadowRoot.querySelector('#theme-refresh');
    if (!themeRefreshEl) {
      return;
    }

    if (!this.listenersInitialized) {
      const themeToggleEl = shadowRoot.querySelector('#theme-toggle');
      themeToggleEl?.addEventListener('click', this.onThemeToggleClickBound);
      themeRefreshEl.addEventListener('click', this.onThemeRefreshClickBound);
      const helpViewEl = shadowRoot.querySelector('#help-view');
      helpViewEl?.addEventListener('click', this.onHelpViewClickBound);
      this.listenersInitialized = true;
    }

    const toggleEl = shadowRoot.querySelector('#theme-toggle') as HTMLButtonElement;
    // A toggle button keeps one fixed name ("Dark theme") and reports its state through
    // aria-pressed, which only accepts "true"/"false" (it held "light"/"dark" before).
    toggleEl.setAttribute('aria-pressed', this.dataset.theme === 'dark' ? 'true' : 'false');

    if (this.dataset.canRefresh !== 'true') {
      themeRefreshEl.setAttribute('disabled', 'true');
    } else {
      themeRefreshEl.removeAttribute('disabled');
    }
  }
}

interface ThemeToggleEventDetail {
  theme: 'light' | 'dark';
}

declare global {
  interface GlobalEventHandlersEventMap {
    'help-page-open': CustomEvent;
    'theme-refresh': CustomEvent;
    'theme-toggled': CustomEvent<ThemeToggleEventDetail>;
  }

  interface HTMLElementTagNameMap {
    'extension-actions': ExtensionActions;
  }
}

if (!customElements.get('extension-actions')) {
  customElements.define('extension-actions', ExtensionActions);
}
import styles from './index.css';
import html from './index.html';

/**
 * @todo Add debounce and update in response to
 */
class SearchInput extends HTMLElement {
  public static get observedAttributes() {
    return ['data-disabled', 'data-search'];
  }

  declare readonly dataset: {
    /**
     * Boolean representing if element CTAs and inputs should be actionable by the user.
     */
    disabled: 'true' | 'false';

    /**
     * The current search term from session state, mirrored into the input (e.g. cleared on store switch).
     */
    search?: string;
  };

  private listenersInitialized = false;
  private onSearchChangeBound = this.onSearchChange.bind(this);
  private onClearSearchClickBound = this.onClearSearchClick.bind(this);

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

  private onSearchChange(event: Event) {
    console.log('onSearchChange: ', event);
    const input = event.target as HTMLInputElement;
    const searchValue = input.value.trim();
    const searchEvent = new CustomEvent('set-search-input', {
      bubbles: true,
      composed: true,
      detail: {
        search: searchValue
      }
    });
    input.dispatchEvent(searchEvent);
  }

  private onClearSearchClick(event: Event) {
    console.log('onClearSearchClick: ', event);
    const shadowRoot = this.initializeShadowRoot();
    const searchEl = shadowRoot.querySelector('#search') as HTMLInputElement;
    searchEl.value = '';
    searchEl.focus();

    const searchEvent = new CustomEvent('set-search-input', {
      bubbles: true,
      composed: true,
      detail: {
        search: ''
      }
    });
    searchEl.dispatchEvent(searchEvent);
  }

  private render() {
    console.log('render');
    const shadowRoot = this.initializeShadowRoot();
    const searchEl = shadowRoot.querySelector('#search') as HTMLInputElement;
    const clearSearchEl = shadowRoot.querySelector('#clear-search') as HTMLButtonElement;
    if (!this.listenersInitialized) {
      searchEl.addEventListener('input', this.onSearchChangeBound);
      clearSearchEl.addEventListener('click', this.onClearSearchClickBound);
      this.listenersInitialized = true;
    }

    if (this.dataset.disabled === 'true') {
      searchEl.setAttribute('disabled', 'true');
      clearSearchEl.setAttribute('disabled', 'true');
    } else {
      searchEl.removeAttribute('disabled');
      clearSearchEl.removeAttribute('disabled');
    }

    // Mirror state into the box, but never while the user is typing in it: state lags keystrokes
    // (it round-trips through chrome.storage), so syncing then would drop characters.
    const search = this.dataset.search ?? '';
    if (shadowRoot.activeElement !== searchEl && searchEl.value.trim() !== search) {
      searchEl.value = search;
    }
  }
}

interface SetSearchInputEventDetail {
  search: string;
}

declare global {
  interface GlobalEventHandlersEventMap {
    'set-search-input': CustomEvent<SetSearchInputEventDetail>;
  }

  interface HTMLElementTagNameMap {
    'search-input': SearchInput;
  }
}

if (!customElements.get('search-input')) {
  customElements.define('search-input', SearchInput);
}
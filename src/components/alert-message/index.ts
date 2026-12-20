import styles from './index.css';
import html from './index.html';

class AlertMessage extends HTMLElement {
  public static get observedAttributes() {
    return ['data-closable', 'data-fade-time', 'data-message', 'data-title', 'data-type'];
  }

  declare readonly dataset: {
    closable: 'true' | 'false';
    fadeTime: string;
    message: string;
    title: string;
    type: 'error' | 'success' | 'info' | 'warning';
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
    const event = new CustomEvent<null>('close-alert', {
      bubbles: true,
      composed: true
    });

    this.dispatchEvent(event);
  }

  private render() {
    const shadowRoot = this.initializeShadowRoot();
    if (!this.listenersInitialized) {
      const closeEl = shadowRoot.querySelector('.close');
      closeEl?.addEventListener('click', this.onCloseClickBound);
      this.listenersInitialized = true;
    }

    const titleEl = shadowRoot.querySelector('.title');
    if (!titleEl) {
      return;
    }

    titleEl.textContent = this.dataset.title;

    const messageEl = shadowRoot.querySelector('.message');
    if (!messageEl) {
      return;
    }

    messageEl.innerHTML = this.dataset.message;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'close-alert': CustomEvent<null>;
  }

  interface HTMLElementTagNameMap {
    'alert-message': AlertMessage;
  }
}

if (!customElements.get('alert-message')) {
  customElements.define('alert-message', AlertMessage);
}
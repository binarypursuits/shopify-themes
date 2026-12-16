import styles from './index.css';
import html from './index.html';

class AlertMessage extends HTMLElement {
  declare readonly dataset: {
    show: 'true' | 'false';
  };

  public connectedCallback() {
    this.initializeShadowRoot();
  }

  private initializeShadowRoot(): ShadowRoot {


    if (this.shadowRoot) {
      return this.shadowRoot;
    }

    const shadowRoot = this.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `<style>${styles}</style>${html}`;
    return shadowRoot;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'alert-message': AlertMessage;
  }
}

if (!customElements.get('alert-message')) {
  customElements.define('alert-message', AlertMessage);
}
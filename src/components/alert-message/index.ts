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
  private removeBound = this.remove.bind(this);
  private fadeTimer: ReturnType<typeof setTimeout> | undefined;

  public connectedCallback() {
    this.initializeShadowRoot();
    this.render();
  }

  public disconnectedCallback() {
    // A closed or replaced alert must not keep a pending timer that would fire against it later.
    this.clearFadeTimer();
  }

  private clearFadeTimer() {
    if (this.fadeTimer !== undefined) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = undefined;
    }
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
    this.remove();
  }

  private render() {
    const shadowRoot = this.initializeShadowRoot();

    // Errors and warnings get role="alert" so screen readers announce them immediately. Info and
    // success get no role: the #alert container is an aria-live="polite" region and announces them
    // at the next pause. A second live role on them would nest live regions and double-announce.
    const isUrgent = this.dataset.type === 'error' || this.dataset.type === 'warning';
    if (isUrgent) {
      this.setAttribute('role', 'alert');
    } else {
      this.removeAttribute('role');
    }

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

    const messageEl = shadowRoot.querySelector('.message-text');
    if (!messageEl) {
      return;
    }

    // Plain text only: messages can contain store handles and error text. A link or button goes
    // in as a child element with slot="action" instead of as markup in the message.
    messageEl.textContent = this.dataset.message;

    // render() runs on every attribute change, so cancel the previous countdown before starting a
    // new one. Otherwise each re-render stacks another timer and the earliest one removes the
    // alert before the full fade time has passed since its latest content.
    this.clearFadeTimer();
    if (this.dataset.fadeTime) {
      const time = parseInt(this.dataset.fadeTime, 10);
      this.fadeTimer = setTimeout(this.removeBound, time);
    }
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
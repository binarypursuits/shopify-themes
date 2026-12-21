import { normalizeCustomDomain } from '../../data-store/custom-domain';
import { normalizeStoreHandle } from '../../store-handle';
import styles from './index.css';
import html from './index.html';

class StoreHandleInput extends HTMLElement {
  public static get observedAttributes() {
    return ['data-show', 'data-store-handle', 'data-store-domain'];
  }

  declare readonly dataset: {
    /**
     * Whether the form is currently submitting (waiting for a response from the background script).
     */
    loading: 'false' | 'true';
    /**
     * Boolean value used to show the form content
     */
    show: 'false' | 'true';

    /**
     * The current state of the form submission, either success or error. This is used to show a
     * success or error message after the form is submitted.
     */
    submitState: 'success' | 'error';

    /**
     * The store handle associated with a Shopify store
     * 
     * @example "my-online-store"
     */
    storeHandle: string;

    /**
     * A store's custom domain
     */
    storeDomain: string;
  };

  private listenerInitialized = false;
  private onFormSubmitBound = this.onFormSubmit.bind(this);
  private onFormCancelBound = this.onFormCancel.bind(this);
  private onSetDomainChangeBound = this.onSetDomainChange.bind(this);
  private onCloseClickBound = this.onCloseClick.bind(this);
  private onHandleInputBound = this.onHandleInput.bind(this);

  public connectedCallback() {
    this.initializeShadowRoot();

    this.render();
  }

  public disconnectedCallback() {
    const shadowRoot = this.initializeShadowRoot();
    const checkbox = shadowRoot.querySelector('#set-domain') as HTMLInputElement;
    checkbox.removeEventListener('change', this.onSetDomainChangeBound);
    const cancel = shadowRoot.querySelector('button[type="reset"]');
    cancel?.removeEventListener('click', this.onFormCancelBound);
    const close = shadowRoot.querySelector('#close');
    close?.removeEventListener('click', this.onFormCancelBound);
    const form = shadowRoot.querySelector('form') as HTMLFormElement;
    form.removeEventListener('submit', this.onFormSubmitBound);
    const handleInput = shadowRoot.querySelector('#store-handle');
    handleInput?.removeEventListener('input', this.onHandleInputBound);
    const domainInput = shadowRoot.querySelector('#custom-domain');
    domainInput?.removeEventListener('input', this.onHandleInputBound);
  }

  private onHandleInput(event: Event) {
    // Clear the custom error (handle or domain field) so the form can be submitted again
    (event.currentTarget as HTMLInputElement).setCustomValidity('');
  }

  public attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    this.initializeShadowRoot();
    // The renderer rewrites these attributes on every state change, often with the same value.
    // Re-rendering then would overwrite what the user is typing and uncheck "Set Domain".
    if (oldValue === newValue) {
      return;
    }

    // Clear the fields when the form closes, however it closes. A submit doesn't reset them itself:
    // if saving fails the form stays open with the user's input, so they can retry.
    if (name === 'data-show' && newValue === 'false') {
      this.resetForm();
    }

    this.render();

    // Focus the handle field when the form opens. Only on the transition to shown, not on every
    // render, or focus would jump back here while the user is on the domain field or buttons.
    if (name === 'data-show' && newValue === 'true') {
      const handleInput =
        this.initializeShadowRoot().querySelector('#store-handle') as HTMLInputElement;
      handleInput.focus();
    }
  }

  /**
   * Shows or hides the custom domain field. A hidden field is also disabled and its error cleared:
   * an invalid hidden field would otherwise block submit with no visible message.
   */
  private setDomainShown(shown: boolean) {
    const shadowRoot = this.initializeShadowRoot();
    const checkbox = shadowRoot.querySelector('#set-domain') as HTMLInputElement;
    const domain = shadowRoot.querySelector('#custom-domain') as HTMLInputElement;
    const label = shadowRoot.querySelector('label[for="custom-domain"]');
    checkbox.checked = shown;
    domain.hidden = !shown;
    domain.disabled = !shown;
    label?.toggleAttribute('hidden', !shown);
    if (!shown) {
      domain.setCustomValidity('');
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

  private onSetDomainChange(event: Event) {
    const checkbox = event.currentTarget as HTMLInputElement;
    this.setDomainShown(checkbox.checked);
  }

  private onFormSubmit(event: SubmitEvent) {
    event.preventDefault(); // stop the browser from navigating/reloading

    const form = event.target as HTMLFormElement;
    const data = parseAddStoreForm(form);

    if (data.storeHandle === null) {
      const handleInput = form.elements.namedItem('store-handle') as HTMLInputElement;
      handleInput.setCustomValidity(
        'Enter the handle from your store\'s myshopify.com address, e.g. my-store (lowercase ' +
        'letters, numbers and hyphens).'
      );
      handleInput.reportValidity();
      return;
    }

    if (data.customDomain === null) {
      const domainInput = form.elements.namedItem('custom-domain') as HTMLInputElement;
      domainInput.setCustomValidity('Enter a storefront domain, e.g. shop.example.com');
      domainInput.reportValidity();
      return;
    }

    const addEvent = new CustomEvent('add-store-handle', {
      bubbles: true,
      composed: true,
      detail: {
        old_handle: this.dataset.storeHandle,
        handle: data.storeHandle,
        domain: data.customDomain
      }
    });

    // No reset here: the form is cleared when it closes after a successful save (see data-show).
    this.dispatchEvent(addEvent);
  }

  private onCloseClick(_event: Event) {
    this.resetForm();
    this.dispatchEvent(new CustomEvent('close-store-handle-form', {
      bubbles: true,
      composed: true
    }));
  }

  private onFormCancel(_event: Event) {
    this.resetForm();
    this.dispatchEvent(new CustomEvent('close-store-handle-form', {
      bubbles: true,
      composed: true
    }));
  }

  private resetForm() {
    const shadowRoot = this.initializeShadowRoot();
    this.setDomainShown(false);
    const handleInput = shadowRoot.querySelector('#store-handle') as HTMLInputElement;
    handleInput.value = '';
    handleInput.setCustomValidity('');
    const domainInput = shadowRoot.querySelector('#custom-domain') as HTMLInputElement;
    domainInput.value = '';
  }

  private render() {
    const shadowRoot = this.initializeShadowRoot();
    if (!this.listenerInitialized) {
      const close = shadowRoot.querySelector('#close') as HTMLButtonElement;
      close.addEventListener('click', this.onCloseClickBound);
      const checkbox = shadowRoot.querySelector('#set-domain') as HTMLInputElement;
      checkbox.addEventListener('change', this.onSetDomainChangeBound);
      const cancel = shadowRoot.querySelector('button[type="reset"]');
      cancel?.addEventListener('click', this.onFormCancelBound);
      const form = shadowRoot.querySelector('form') as HTMLFormElement;
      form.addEventListener('submit', this.onFormSubmitBound);
      const handleInput = shadowRoot.querySelector('#store-handle') as HTMLInputElement;
      handleInput.addEventListener('input', this.onHandleInputBound);
      const domainInput = shadowRoot.querySelector('#custom-domain') as HTMLInputElement;
      domainInput.addEventListener('input', this.onHandleInputBound);
      this.listenerInitialized = true;
    }

    const isEdit = Boolean(this.dataset.storeHandle);
    const heading = shadowRoot.querySelector('h1');
    if (heading) {
      heading.textContent = isEdit ? 'Edit Shopify Store' : 'Add Shopify Store';
    }

    const submit = shadowRoot.querySelector('button[type="submit"]');
    if (!submit) {
      console.warn('No submit button found in <store-handle-form> shadow DOM.');
      return;
    }

    submit.setAttribute('aria-label', isEdit ? 'Save store' : 'Add store');
    submit.setAttribute('title', isEdit ? 'Save store' : 'Add store');

    if (this.dataset.storeHandle) {
      const input = shadowRoot.querySelector('#store-handle') as HTMLInputElement;
      input.value = this.dataset.storeHandle;
    }

    if (this.dataset.storeDomain) {
      const input = shadowRoot.querySelector('#custom-domain') as HTMLInputElement;
      input.value = this.dataset.storeDomain;
      this.setDomainShown(true);
    } else {
      this.setDomainShown(false);
    }
  }
}

function getString(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

export function parseAddStoreForm(form: HTMLFormElement): AddStoreHandleForm {
  const formData = new FormData(form);
  const parsed: AddStoreHandleForm = {
    storeHandle: normalizeStoreHandle(getString(formData, 'store-handle'))
  };

  const box = form.elements.namedItem('set-domain') as HTMLInputElement;
  const customDomain = getString(formData, 'custom-domain').trim();
  if (box.checked && customDomain) {
    parsed.customDomain = normalizeCustomDomain(customDomain);
  }

  return parsed;
}

interface AddStoreHandleForm {
  /** Normalized handle (trimmed, lowercased, URL stripped), or null if it isn't a valid handle. */
  storeHandle: string | null;
  setDomain?: boolean;
  /**
   * Normalized origin (e.g. "https://shop.example.com"), undefined when no domain was entered,
   * or null when one was entered but isn't a valid storefront domain.
   */
  customDomain?: string | null;
}

interface AddStoreHandleEventDetail {
  old_handle: string;
  handle: string;
  domain?: string;
}

declare global {
  interface GlobalEventHandlersEventMap {
    'add-store-handle': CustomEvent<AddStoreHandleEventDetail>;
    'close-store-handle-form': CustomEvent;
  }

  interface HTMLElementTagNameMap {
    'store-handle-form': StoreHandleInput;
  }
}

if (!customElements.get('store-handle-form')) {
  customElements.define('store-handle-form', StoreHandleInput);
}
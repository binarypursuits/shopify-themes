import { ICON_CHECK, ICON_DELETE, ICON_EDIT, svg } from '../../icons';
import styles from './index.css';
import html from './index.html';

class StoreSelectInput extends HTMLElement {
  public static get observedAttributes() {
    return ['data-active-store', 'data-selected-store', 'data-store-handle-csv', 'data-select-open'];
  }

  declare readonly dataset: {
    /**
     * Boolean representing if element CTAs and inputs should be actionable by the user.
     */
    disabled: 'true' | 'false';

    /**
     * The active store handle associated with displayed themes
     * 
     * @example "my-online-store"
     */
    selectedStore: string;

    /**
     * CSV string of store handle for display in the drop down
     */
    storeHandleCsv: string;

    /**
     * Boolean representing if the select dropdown is active
     */
    selectOpen: 'true' | 'false';
  };

  private listenersInitialized = false;
  private onToggleSelectOpenBound = this.onToggleSelectOpen.bind(this);
  private onEditClickBound = this.onEditClick.bind(this);
  private onRemoveClickBound = this.onRemoveClick.bind(this);
  private onStoreClickBound = this.onStoreClick.bind(this);
  private onShowFormClickBound = this.onShowFormClick.bind(this);

  public connectedCallback() {
    this.initializeShadowRoot();
    this.render();
  }

  public attributeChangedCallback(name: string, oldValue: string, newValue: string) {
    this.initializeShadowRoot();
    if (!this.isConnected || oldValue === newValue) {
      return;
    }

    // Opening/closing only changes ARIA state; a full render would rebuild the list and drop focus.
    if (name === 'data-select-open') {
      this.renderExpanded();
      return;
    }

    this.render();
  }

  /** Mirrors the list's open state onto the combobox input and the toggle button. */
  private renderExpanded() {
    const shadowRoot = this.initializeShadowRoot();
    const expanded = this.dataset.selectOpen === 'true' ? 'true' : 'false';
    shadowRoot.querySelector('#store-input')
      ?.setAttribute('aria-expanded', expanded);
    shadowRoot.querySelector('#select-toggle')
      ?.setAttribute('aria-expanded', expanded);
  }

  private initializeShadowRoot(): ShadowRoot {
    if (this.shadowRoot) {
      return this.shadowRoot;
    }

    const shadowRoot = this.attachShadow({ mode: 'open' });
    shadowRoot.innerHTML = `<style>${styles}</style>${html}`;
    return shadowRoot;
  }

  private onEditClick(event: Event) {

    const target = event.currentTarget as HTMLButtonElement;
    console.log('button: ', target);
    const store = target.name;
    const editEvent = new CustomEvent('edit-store-handle', {
      bubbles: true,
      composed: true,
      detail: {
        handle: store
      }
    });
    console.log('onEditClick: ', editEvent);
    this.dispatchEvent(editEvent);
  }

  private onRemoveClick(event: Event) {
    console.log('onRemoveClick: ', event);
    const target = event.currentTarget as HTMLButtonElement;
    const removeEvent = new CustomEvent('remove-store-handle', {
      bubbles: true,
      composed: true,
      detail: {
        handle: target.name
      }
    });

    this.dispatchEvent(removeEvent);
  }

  private onToggleSelectOpen(_event: Event) {
    console.log('onToggleSelectOpen');
    // aria-expanded is updated by renderExpanded() once the new state comes back as data-select-open.
    const currentState = this.dataset.selectOpen === 'true';
    const openEvent = new CustomEvent<SelectOpenStateEventDetail>('select-open-state', {
      bubbles: true,
      composed: true,
      detail: {
        open: !currentState
      }
    });
    this.dispatchEvent(openEvent);
  }

  private emitShowStoreThemes(store: string) {
    const event = new CustomEvent<ShowStoreThemesEventDetail>('show-store-themes', {
      bubbles: true,
      composed: true,
      detail: {
        handle: store
      }
    });
    this.dispatchEvent(event);
  }

  private onStoreClick(event: Event) {
    const target = event.target as HTMLButtonElement;
    const store = target.name;
    console.log(store);

    this.emitShowStoreThemes(store);
  }

  private onShowFormClick(_event: Event) {
    console.log('onShowFormClick');
    this.dispatchEvent(new CustomEvent('show-store-handle-form', {
      bubbles: true,
      composed: true
    }));
  }

  private renderSelectOptions() {
    const shadowRoot = this.initializeShadowRoot();
    const storeList = shadowRoot.getElementById('store-list') as HTMLUListElement;

    const items: HTMLLIElement[] = [];
    if (this.dataset.storeHandleCsv) {
      const stores = this.dataset.storeHandleCsv.split(',');
      let index = 0;
      for (const store of stores) {
        const li = document.createElement('li');
        li.id = `store-opt-${index}`;
        li.className = 'tt-cb-opt' + (store === this.dataset.selectedStore ? ' is-active' : '');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(store === this.dataset.selectedStore));
        const ck = document.createElement('span');
        ck.className = 'ck';
        ck.append(svg(ICON_CHECK));
        li.append(ck);
        const storeButton = document.createElement('button');
        storeButton.type = 'button';
        storeButton.name = store;
        storeButton.classList.add('store-action');
        storeButton.classList.add('store-name');
        storeButton.textContent = store;
        storeButton.addEventListener('click', this.onStoreClickBound);
        li.appendChild(storeButton);
        // Icon-only buttons: give each an accessible name that says which store it acts on.
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.name = store;
        editButton.setAttribute('aria-label', `Edit ${store}`);
        editButton.title = `Edit ${store}`;
        editButton.classList.add('store-action');
        editButton.appendChild(svg(ICON_EDIT));
        editButton.addEventListener('click', this.onEditClickBound);
        li.appendChild(editButton);
        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.name = store;
        removeButton.setAttribute('aria-label', `Remove ${store}`);
        removeButton.title = `Remove ${store}`;
        removeButton.classList.add('store-action');
        removeButton.appendChild(svg(ICON_DELETE));
        removeButton.addEventListener('click', this.onRemoveClickBound);
        li.appendChild(removeButton);
        items.push(li);
        index++;
      }
    }

    storeList.replaceChildren(...items);
  }


  private render() {
    console.log('render');
    const shadowRoot = this.initializeShadowRoot();
    const showForm = shadowRoot.querySelector('#show-store-handle-form');
    if (!showForm) {
      return;
    }

    if (!this.listenersInitialized) {
      const selectToggle = shadowRoot.querySelector('#select-toggle');
      selectToggle?.addEventListener('click', this.onToggleSelectOpenBound);
      showForm.addEventListener('click', this.onShowFormClickBound);
      this.listenersInitialized = true;
    }

    const storeInput = shadowRoot.querySelector('#store-input') as HTMLInputElement;
    // Set the property, not the attribute: once .value has been assigned, removing the attribute
    // no longer clears what the input shows.
    storeInput.value = this.dataset.selectedStore || ''; // undefined before the first render sets it

    if (!this.dataset.storeHandleCsv) {
      showForm.classList.add('highlight');
    } else {
      showForm.classList.remove('highlight');
    }

    this.renderSelectOptions();
    this.renderExpanded();
  }
}

interface StoreHandleEventDetail {
  handle: string;
}

type ShowStoreThemesEventDetail = StoreHandleEventDetail;
type EditStoreHandleEventDetail = StoreHandleEventDetail;
type RemoveStoreHandleEventDetail = StoreHandleEventDetail;

interface SelectOpenStateEventDetail {
  open: boolean;
}

declare global {
  interface GlobalEventHandlersEventMap {
    'show-store-themes': CustomEvent<ShowStoreThemesEventDetail>;
    'select-open-state': CustomEvent<SelectOpenStateEventDetail>;
    'edit-store-handle': CustomEvent<EditStoreHandleEventDetail>;
    'show-store-handle-form': CustomEvent;
    'remove-store-handle': CustomEvent<RemoveStoreHandleEventDetail>;
  }
  interface HTMLElementTagNameMap {
    'store-select-input': StoreSelectInput;
  }
}

if (!customElements.get('store-select-input')) {
  customElements.define('store-select-input', StoreSelectInput);
}
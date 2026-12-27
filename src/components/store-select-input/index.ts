import { ICON_DELETE, ICON_EDIT, svg } from '../../icons';
import styles from './index.css';
import html from './index.html';

class StoreSelectInput extends HTMLElement {
  public static get observedAttributes() {
    return [
      'data-active-store',
      'data-selected-store',
      'data-store-handle-csv',
      'data-select-open'
    ];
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
  private onClearClickBound = this.onClearClick.bind(this);
  private onInputFocusBound = this.onInputFocus.bind(this);
  private onInputMouseEnterBound = this.onInputMouseEnter.bind(this);
  private onPointerLeaveBound = this.onPointerLeave.bind(this);
  private onFocusOutBound = this.onFocusOut.bind(this);
  private onKeepFocusMouseDownBound = this.onKeepFocusMouseDown.bind(this);
  private onKeyDownBound = this.onKeyDown.bind(this);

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

    // Only watch for the pointer leaving while the list is open. The fieldset holds both the input
    // and the dropdown, so moving between them doesn't count as leaving.
    const fieldset = shadowRoot.querySelector('fieldset');
    if (expanded === 'true') {
      fieldset?.addEventListener('mouseleave', this.onPointerLeaveBound);
    } else {
      fieldset?.removeEventListener('mouseleave', this.onPointerLeaveBound);
    }
  }

  private getInput(): HTMLInputElement | null {
    return this.initializeShadowRoot().querySelector<HTMLInputElement>('#store-input');
  }

  /**
   * Moves focus to the input before the list closes or is rebuilt under a focused button, so focus
   * isn't dropped to <body>. The list is still open at this point, so focusing the input does not
   * emit another select-open-state.
   */
  private focusInput() {
    const input = this.getInput();
    const shadowRoot = this.initializeShadowRoot();
    if (input && shadowRoot.activeElement !== input) {
      input.focus();
    }
  }

  /**
   * Arrow keys move real focus, so each button shows its own :focus-visible ring and Enter / Space
   * activate it natively. Down / Up move between rows (keeping the column), Right / Left step
   * through the buttons in order, the way Tab / Shift+Tab do.
   */
  private onKeyDown(event: KeyboardEvent) {
    const shadowRoot = this.initializeShadowRoot();
    const input = this.getInput();
    const active = shadowRoot.activeElement;
    const isOpen = this.dataset.selectOpen === 'true';

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        this.focusInput();
        this.emitSelectOpenState(false);
      }

      return;
    }

    const rows = Array.from(shadowRoot.querySelectorAll<HTMLLIElement>('#store-list li'));
    const buttons =
      rows.flatMap((row) => Array.from(row.querySelectorAll<HTMLButtonElement>('.store-action')));

    // From the input only Down does anything; the input is read-only, so other keys are left alone.
    if (active === input) {
      if (event.key !== 'ArrowDown') {
        return;
      }

      event.preventDefault();
      if (!isOpen) {
        // The list is display: none until it opens, so it can't take focus yet; the next Down will.
        this.emitSelectOpenState(true);
        return;
      }

      buttons[0]?.focus();
      return;
    }

    const index = buttons.indexOf(active as HTMLButtonElement);
    if (index === -1) {
      return;
    }

    const row = rows.findIndex((li) => li.contains(active));
    const column =
      Array.from(rows[row].querySelectorAll('.store-action')).indexOf(active as HTMLButtonElement);
    const sameColumn =
      (r: number) => rows[r]?.querySelectorAll<HTMLButtonElement>('.store-action')[column];

    let next: HTMLElement | null | undefined;
    switch (event.key) {
      case 'ArrowRight':
        next = buttons[index + 1];
        break;
      case 'ArrowLeft':
        next = index === 0 ? input : buttons[index - 1];
        break;
      case 'ArrowDown':
        next = sameColumn(row + 1);
        break;
      case 'ArrowUp':
        next = row === 0 ? input : sameColumn(row - 1);
        break;
      default:
        return;
    }

    event.preventDefault(); // stop the list scrolling as well as moving focus
    next?.focus();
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
    this.emitEditStoreHandle((event.currentTarget as HTMLButtonElement).name);
  }

  private onRemoveClick(event: Event) {
    // The removed row's buttons are about to be rebuilt away; keep focus in the component.
    this.focusInput();
    this.emitRemoveStoreHandle((event.currentTarget as HTMLButtonElement).name);
  }

  private emitEditStoreHandle(store: string) {
    const event = new CustomEvent<EditStoreHandleEventDetail>('edit-store-handle', {
      bubbles: true,
      composed: true,
      detail: {
        handle: store
      }
    });

    this.dispatchEvent(event);
  }

  private emitRemoveStoreHandle(store: string) {
    const event = new CustomEvent<RemoveStoreHandleEventDetail>('remove-store-handle', {
      bubbles: true,
      composed: true,
      detail: {
        handle: store
      }
    });

    this.dispatchEvent(event);
  }

  private onToggleSelectOpen(_event: Event) {
    this.emitSelectOpenState(this.dataset.selectOpen !== 'true');
  }

  private onInputFocus(_event: FocusEvent) {
    this.emitSelectOpenState(true);
  }

  private onInputMouseEnter(_event: MouseEvent) {
    this.emitSelectOpenState(true);
  }

  /** Closes the list once the pointer leaves both the input and the dropdown. */
  private onPointerLeave(_event: MouseEvent) {
    const shadowRoot = this.initializeShadowRoot();
    // A focused list button is about to be hidden; keep focus in the component.
    const active = shadowRoot.activeElement;
    if (active && shadowRoot.querySelector('#store-list')?.contains(active)) {
      this.focusInput();
    }

    this.emitSelectOpenState(false);
  }

  /**
   * Closes the list once focus leaves the component entirely (e.g. tabbing on to the next field),
   * from the input, the toggle, or any store / edit / remove button in the list.
   */
  private onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    const shadowRoot = this.initializeShadowRoot();
    if (next && shadowRoot.contains(next)) {
      return;
    }

    this.emitSelectOpenState(false);
  }

  /** Stops a mouse press from taking focus off the input, so its blur cannot close the list
   * mid-click. */
  private onKeepFocusMouseDown(event: MouseEvent) {
    event.preventDefault();
  }

  private emitSelectOpenState(open: boolean) {
    // aria-expanded is updated by renderExpanded() once the new state comes back as
    // data-select-open.
    if ((this.dataset.selectOpen === 'true') === open) {
      return;
    }

    this.dispatchEvent(new CustomEvent<SelectOpenStateEventDetail>('select-open-state', {
      bubbles: true,
      composed: true,
      detail: {
        open
      }
    }));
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
    const target = event.currentTarget as HTMLButtonElement;
    // Picking a store closes the list; when chosen from the keyboard the focused button would
    // vanish.
    this.focusInput();
    this.emitShowStoreThemes(target.name);
  }

  private onClearClick(_event: Event) {
    const event = new CustomEvent('clear-active-store', {
      bubbles: true,
      composed: true
    });

    this.dispatchEvent(event);

    // The clear button hides once the store is cleared; move focus to the input rather than
    // letting it drop to <body>, so the user can pick another store straight away.
    const shadowRoot = this.initializeShadowRoot();
    const input = shadowRoot.querySelector<HTMLInputElement>('#store-input');
    if (!input) {
      console.warn('Unable to locate store input to focus after clearing active store');
      return;
    }

    input.focus();
  }

  private onShowFormClick(_event: Event) {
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
    const shadowRoot = this.initializeShadowRoot();
    const showForm = shadowRoot.querySelector('#show-store-handle-form');
    if (!showForm) {
      return;
    }

    if (!this.listenersInitialized) {
      const selectToggle = shadowRoot.querySelector<HTMLButtonElement>('#select-toggle');
      selectToggle?.addEventListener('click', this.onToggleSelectOpenBound);
      selectToggle?.addEventListener('mousedown', this.onKeepFocusMouseDownBound);
      shadowRoot.querySelector<HTMLButtonElement>('#clear-store')
        ?.addEventListener('click', this.onClearClickBound);
      shadowRoot.querySelector<HTMLUListElement>('#store-list')
        ?.addEventListener('mousedown', this.onKeepFocusMouseDownBound);
      const input = shadowRoot.querySelector<HTMLInputElement>('#store-input');
      input?.addEventListener('focus', this.onInputFocusBound);
      input?.addEventListener('mouseenter', this.onInputMouseEnterBound);
      // On the shadow root, so it handles keys from the input and the list buttons alike.
      shadowRoot.addEventListener('keydown', this.onKeyDownBound as EventListener);
      shadowRoot.addEventListener('focusout', this.onFocusOutBound as EventListener);
      showForm.addEventListener('click', this.onShowFormClickBound);
      this.listenersInitialized = true;
    }

    const storeInput = shadowRoot.querySelector('#store-input') as HTMLInputElement;
    // Set the property, not the attribute: once .value has been assigned, removing the attribute
    // no longer clears what the input shows.
    storeInput.value = this.dataset.selectedStore || '';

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
    'clear-active-store': CustomEvent;
    'remove-store-handle': CustomEvent<RemoveStoreHandleEventDetail>;
  }
  interface HTMLElementTagNameMap {
    'store-select-input': StoreSelectInput;
  }
}

if (!customElements.get('store-select-input')) {
  customElements.define('store-select-input', StoreSelectInput);
}
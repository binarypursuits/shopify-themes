import styles from './index.css';
import html from './index.html';

class PaginationControls extends HTMLElement {
  public static get observedAttributes() {
    return ['data-current-index', 'data-per-page', 'data-total-rows'];
  }

  declare readonly dataset: {
    /**
     * The active store handle associated with displayed themes
     * 
     * @example "my-online-store"
     */
    currentIndex: string;

    totalRows: string;

    /**
     * CSV string of store handle for display in the drop down
     */
    perPage: string;
  };

  private listenersInitialized = false;
  private onPaginationFirstClickBound = this.onPaginationFirstClick.bind(this);
  private onPaginationPrevClickBound = this.onPaginationPrevClick.bind(this);
  private onPaginationNextClickBound = this.onPaginationNextClick.bind(this);
  private onPaginationLastClickBound = this.onPaginationLastClick.bind(this);
  private onPerPageChangeBound = this.onPerPageChange.bind(this);


  private onRemoveClickBound = this.onRemoveClick.bind(this);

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

  private onEditClick(event: Event) {
    console.log('onEditClick: ', event);
  }

  private onRemoveClick(event: Event) {
    console.log('onRemoveClick: ', event);
  }

  private onPaginationFirstClick(_event: Event) {
    this.dispatchPaginationEvent(0, parseInt(this.dataset.perPage, 10));
  }

  private onPaginationPrevClick(_event: Event) {
    const currentIndex = parseInt(this.dataset.currentIndex, 10);
    const newPage = currentIndex - 1;
    this.dispatchPaginationEvent(newPage, parseInt(this.dataset.perPage, 10));
  }

  private onPaginationNextClick(_event: Event) {
    const currentIndex = parseInt(this.dataset.currentIndex, 10);
    const newPage = currentIndex + 1;
    this.dispatchPaginationEvent(newPage, parseInt(this.dataset.perPage, 10));
  }

  private onPaginationLastClick(_event: Event) {
    const perPage = parseInt(this.dataset.perPage, 10);
    const totalPages = Math.ceil(parseInt(this.dataset.totalRows, 10) / perPage);
    this.dispatchPaginationEvent(Math.max(totalPages - 1, 0), perPage);
  }

  private onPerPageChange(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const perPage = parseInt(select.value, 10);
    // Recompute the page so the first row currently shown stays in view. Keeping the old index
    // would point past the end when the page size grows (e.g. page 3 of 10s → "page 3" of 50s).
    const firstRow = parseInt(this.dataset.currentIndex, 10) * parseInt(this.dataset.perPage, 10);
    this.dispatchPaginationEvent(Math.floor(firstRow / perPage), perPage);
  }

  private dispatchPaginationEvent(newPage: number, perPage: number) {
    const paginationEvent = new CustomEvent('set-pagination-state', {
      bubbles: true,
      composed: true,
      detail: {
        new_page: newPage,
        per_page: perPage
      }
    });
    this.dispatchEvent(paginationEvent);
  }

  private render() {
    console.log('render');
    const shadowRoot = this.initializeShadowRoot();
    if (!this.listenersInitialized) {
      const firstEl = shadowRoot.querySelector('#first') as HTMLButtonElement;
      firstEl.addEventListener('click', this.onPaginationFirstClickBound);
      const prevEl = shadowRoot.querySelector('#prev') as HTMLButtonElement;
      prevEl.addEventListener('click', this.onPaginationPrevClickBound);
      const nextEl = shadowRoot.querySelector('#next') as HTMLButtonElement;
      nextEl.addEventListener('click', this.onPaginationNextClickBound);
      const lastEl = shadowRoot.querySelector('#last') as HTMLButtonElement;
      lastEl.addEventListener('click', this.onPaginationLastClickBound);
      const perPageEl = shadowRoot.querySelector('#per-page') as HTMLSelectElement;
      perPageEl.addEventListener('change', this.onPerPageChangeBound);
      this.listenersInitialized = true;
    }

    const currentIndex = parseInt(this.dataset.currentIndex, 10);
    const count = parseInt(this.dataset.totalRows, 10);
    const perPage = parseInt(this.dataset.perPage);
    const totalPages = Math.ceil(count / perPage);
    const currentPage = count !== 0 ? currentIndex + 1 : 0;


    const totalEl = shadowRoot.querySelector('#range') as HTMLSpanElement;
    totalEl.textContent = `${count} result${count === 1 ? '' : 's'}`;

    const firstEl = shadowRoot.querySelector('#first') as HTMLButtonElement;
    const prevEl = shadowRoot.querySelector('#prev') as HTMLButtonElement;
    const nextEl = shadowRoot.querySelector('#next') as HTMLButtonElement;
    const lastEl = shadowRoot.querySelector('#last') as HTMLButtonElement;

    switch (totalPages) {
      case 0:
      case 1:
        firstEl.disabled = true;
        prevEl.disabled = true;
        nextEl.disabled = true;
        lastEl.disabled = true;
        break;
      case 2:
        if (currentPage === 1) {
          firstEl.disabled = true;
          prevEl.disabled = true;
          nextEl.disabled = false;
          lastEl.disabled = false;
        } else {
          firstEl.disabled = false;
          prevEl.disabled = false;
          nextEl.disabled = true;
          lastEl.disabled = true;
        }

        break;
      case 3:
        if (currentPage === 1) {
          firstEl.disabled = true;
          prevEl.disabled = true;
          nextEl.disabled = false;
          lastEl.disabled = false;
        } else if (currentPage === 2) {
          firstEl.disabled = false;
          prevEl.disabled = false;
          nextEl.disabled = false;
          lastEl.disabled = false;
        } else {
          firstEl.disabled = false;
          prevEl.disabled = false;
          nextEl.disabled = true;
          lastEl.disabled = true;
        }

        break;
      default:
        firstEl.disabled = currentPage === 1;
        prevEl.disabled = currentPage === 1;
        nextEl.disabled = currentPage === totalPages;
        lastEl.disabled = currentPage === totalPages;
        break;
    }

    const textEl = shadowRoot.querySelector('#page-text') as HTMLSpanElement;
    textEl.textContent = `Page ${currentPage} of ${totalPages}`;

    const perPageOptions = shadowRoot.querySelectorAll<HTMLOptionElement>('#per-page option');
    for (const pageOption of perPageOptions) {
      if (pageOption.value === this.dataset.perPage) {
        pageOption.selected = true;
      } else {
        pageOption.selected = false;
      }
    }

  }
}

interface SetPaginationStateEventDetail {
  new_page: number;
  per_page: number;
}

declare global {
  interface GlobalEventHandlersEventMap {
    'set-pagination-state': CustomEvent<SetPaginationStateEventDetail>;
  }

  interface HTMLElementTagNameMap {
    'pagination-controls': PaginationControls;
  }
}

if (!customElements.get('pagination-controls')) {
  customElements.define('pagination-controls', PaginationControls);
}
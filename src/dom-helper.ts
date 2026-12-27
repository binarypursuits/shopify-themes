
export function getStoreHandleForm() {
  const formEl = document.querySelector('store-handle-form');
  if (!formEl) {
    throw new Error('Unable to find <store-handle-form> element');
  }

  return formEl;
}

export function getStoreHelpPage() {
  const helpPageEl = document.querySelector('help-page');
  if (!helpPageEl) {
    throw new Error('Unable to find <help-page> element');
  }

  return helpPageEl;
}

export function getAppContainer() {
  const appEl = document.querySelector('#app');
  if (!appEl) {
    throw new Error('Unable to find #app element');
  }

  return appEl;
}

export function getExtensionActions() {
  const actionsEl = document.querySelector('extension-actions');
  if (!actionsEl) {
    throw new Error('Unable to find <extension-actions> element');
  }

  return actionsEl;
}

export function getSearchInput() {
  const searchEl = document.querySelector('search-input');
  if (!searchEl) {
    throw new Error('Unable to find <search-input> element');
  }

  return searchEl;
}

export function getStoreSelectInput() {
  const selectEl = document.querySelector('store-select-input');
  if (!selectEl) {
    throw new Error('Unable to find <store-select-input> element');
  }

  return selectEl;
}

export function getPaginationControls() {
  const paginationEl = document.querySelector('pagination-controls');
  if (!paginationEl) {
    throw new Error('Unable to find <pagination-controls> element');
  }

  return paginationEl;
}

export function getEmptyContainer() {
  const emptyEl = document.querySelector<HTMLElement>('#empty');
  if (!emptyEl) {
    throw new Error('Unable to find #empty element');
  }

  return emptyEl;
}

export function getAlertContainer() {
  const emptyEl = document.querySelector<HTMLElement>('#alert');
  if (!emptyEl) {
    throw new Error('Unable to find #alert element');
  }

  return emptyEl;
}

export function getRowsContainer() {
  const rowsEl = document.querySelector<HTMLElement>('#rows');
  if (!rowsEl) {
    throw new Error('Unable to find #rows element');
  }

  return rowsEl;
}

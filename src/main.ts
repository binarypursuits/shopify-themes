import './components';
import { render, showFormError, showToast } from './renderer';
import * as DS from './data-store';
import * as DOMHelper from './dom-helper';
import { requestAdminHostPermission } from './host-permission';

async function initPopup() {
  let settingsState = await DS.settings.getAll();
  let sessionState = await DS.session.getAll();

  if (!settingsState.intro_screen) {
    await DS.settings.set({ intro_screen: true });
    await DS.session.set({ show_help_page: true });
  } else {
    const helpPage = DOMHelper.getStoreHelpPage();
    helpPage.dataset.mode = 'help';
  }

  DS.settings.subscribe((changed) => {
    settingsState = { ...settingsState, ...changed };
    render(settingsState, sessionState);
  });

  DS.session.subscribe((changed) => {
    sessionState = { ...sessionState, ...changed };
    render(settingsState, sessionState);
  });

  if (sessionState.active_store) {
    onActiveStoreChanged(sessionState.active_store);
  } else if (settingsState.store_handles.length === 1) {
    // If the user has only one store, make it active automatically so they see its themes right
    // away. Only when no store is active yet, or the themes would be fetched twice.
    await DS.session.set({ active_store: settingsState.store_handles[0] });
    await DS.getStoreThemes(settingsState.store_handles[0]);
  }

  render(settingsState, sessionState);

  DS.session.watch('active_store', onActiveStoreChanged);
}

/**
 * Explicitly set handler for when the active store changes which initiates the theme fetch promise
 * via a utility method for the handler.
 */
function onActiveStoreChanged(newStore: string) {
  DS.getStoreThemes(newStore)
    .catch(console.warn);
}

/**
 * Event is fired when the user clicks the toggle theme between light and dark style
 * button in the extension-actions component.
 */
function onThemeToggleClick(event: GlobalEventHandlersEventMap['theme-toggled']) {
  DS.settings.set({ theme: event.detail.theme }).catch(console.warn);
}

/**
 * Event is fired when the user clicks the refresh active store themes button in the
 * extension-actions component.
 */
function onThemeRefreshClick(_event: Event) {
  DS.session.get('active_store').then(DS.getStoreThemes).catch(console.warn);
}

/**
 * Saves the store submitted by the add/edit form. Success is confirmed with a toast; a failure is
 * shown inside the form, which stays open with what the user typed so they can retry.
 */
function onAddStoreHandle(event: GlobalEventHandlersEventMap['add-store-handle']) {
  DS.saveStoreHandle(event.detail.handle, event.detail.domain, event.detail.old_handle)
    .then((result) => {
      if (result.ok) {
        showToast('success', 'Success', `You have successfully ${result.verb} ${result.handle}.`);
      } else {
        showFormError(result.message);
      }
    })
    .catch(console.error);
}

function onShowStoreHandleForm(_event: Event) {
  DS.session
    // "Add Store": an empty form, whatever store was edited last
    .set({ combo_open: false, editing_store: '', show_store_form: true })
    .catch(console.warn);
}

function onCloseStoreHandleForm(_event: Event) {
  DS.session
    .set({ show_store_form: false, editing_store: '' })
    .catch(console.warn);
}

function onShowStoreThemes(event: GlobalEventHandlersEventMap['show-store-themes']) {
  DS.showStoreThemes(event.detail.handle)
    .catch(console.warn);
}

function onSelectOpenState(event: GlobalEventHandlersEventMap['select-open-state']) {
  DS.session
    .set({
      combo_open: event.detail.open
    })
    .catch(console.warn);
}

function onSetSearchInput(event: GlobalEventHandlersEventMap['set-search-input']) {
  DS.session
    .set({
      search: event.detail.search,
      current_index: 0
    })
    .catch(console.warn);
}

/**
 * Updates session state pagination trigger a render in response to user interaction with the
 * <pagination-actions> element.
 */
function onSetPaginationState(event: GlobalEventHandlersEventMap['set-pagination-state']) {
  DS.session
    .set({
      current_index: event.detail.new_page,
      per_page: event.detail.per_page
    })
    .catch(console.warn);
}

function onPreviewThemeAction(event: GlobalEventHandlersEventMap['preview-theme-action']) {
  DS.executePreviewThemeAction(
    event.detail.store_handle,
    parseInt(event.detail.preview_theme_id, 10),
    event.detail.action
  )
    .catch(console.warn);
}

function onHelpPageClose(_event: Event) {
  DS.session
    .set({ show_help_page: false })
    .catch(console.warn);
}

function onHelpPageOpen(_event: Event) {
  DS.session
    .set({ show_help_page: true })
    .catch(console.warn);
}

function onEditStoreHandle(event: GlobalEventHandlersEventMap['edit-store-handle']) {
  DS.editStoreHandle(event.detail.handle)
    .catch(console.error);
}

/**
 * Event is fired when the user clicks the clear button in the store-select-input component.
 * combo_open is left alone: the component moves focus to its input, which opens the list
 * so another store can be picked.
 */
function onClearActiveStore(_event: Event) {
  DS.clearActiveStore()
    .catch(console.warn);
}

/**
 * "Allow access" button in the missing-permission alert. The alert's markup lives in its shadow
 * root, so the button is found through the event's composed path rather than event.target.
 *
 * The permission request runs first, synchronously, while the click still counts as a user
 * gesture. Firefox may close the popup while its permission prompt is open: the grant still sticks,
 * and initPopup() fetches the active store again the next time the popup opens.
 */
function onGrantHostPermissionClick(event: MouseEvent) {
  const isGrantButton = event.composedPath()
    .some((el) => el instanceof HTMLElement && el.dataset.action === 'grant-host-permission');
  if (!isGrantButton) {
    return;
  }

  requestAdminHostPermission()
    .then(async (granted) => {
      if (granted) {
        const activeStore = await DS.session.get('active_store');
        await DS.getStoreThemes(activeStore);
      }
    })
    .catch(console.warn);
}

/**
 * Handles the remove Shopify store handle event emitted by the <store-select-input> element.
 */
function onRemoveStoreHandle(event: GlobalEventHandlersEventMap['remove-store-handle']) {
  DS.removeStoreHandle(event.detail.handle)
    .catch(console.warn);
}

function onDOMContentLoaded() {
  document.addEventListener('theme-toggled', onThemeToggleClick as EventListener);
  document.addEventListener('theme-refresh', onThemeRefreshClick);
  document.addEventListener('add-store-handle', onAddStoreHandle as EventListener);
  document.addEventListener('show-store-themes', onShowStoreThemes as EventListener);
  document.addEventListener('edit-store-handle', onEditStoreHandle as EventListener);
  document.addEventListener('show-store-handle-form', onShowStoreHandleForm);
  document.addEventListener('close-store-handle-form', onCloseStoreHandleForm);
  document.addEventListener('remove-store-handle', onRemoveStoreHandle as EventListener);
  document.addEventListener('clear-active-store', onClearActiveStore);
  document.addEventListener('select-open-state', onSelectOpenState as EventListener);
  document.addEventListener('set-search-input', onSetSearchInput as EventListener);
  document.addEventListener('set-pagination-state', onSetPaginationState as EventListener);
  document.addEventListener('preview-theme-action', onPreviewThemeAction as EventListener);
  document.addEventListener('help-page-close', onHelpPageClose);
  document.addEventListener('help-page-open', onHelpPageOpen);
  document.addEventListener('click', onGrantHostPermissionClick);
}

addEventListener('DOMContentLoaded', onDOMContentLoaded);

void initPopup();
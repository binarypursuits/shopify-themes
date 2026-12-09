import styles from './index.css';
import html from './index.html';

export type ToastType = 'success' | 'error';

export interface ToastOptions {
  type: ToastType;
  title: string;
  message: string;
}

/** How long a success toast stays up (paused while hovered or focused). Errors stay until dismissed. */
const SUCCESS_DURATION_MS = 5000;

/**
 * Bottom-right stack of toast notifications.
 *
 * - The stack is one `popover="manual"` region named "Notifications", so it sits in the top layer
 *   and screen reader users can always find toasts in the same place.
 * - Each toast is announced with document.ariaNotify() where supported, else via a live region.
 * - Success toasts dismiss themselves after a countdown (paused on hover/focus); errors persist.
 * - Dismissing a focused toast moves focus to the next toast, or back to where the user was.
 */
class ToastStack extends HTMLElement {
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

  public show({ type, title, message }: ToastOptions) {
    const shadowRoot = this.initializeShadowRoot();
    const stack = shadowRoot.getElementById('stack') as HTMLDivElement;
    const template = shadowRoot.getElementById('toast-template') as HTMLTemplateElement;

    const toast = (template.content.firstElementChild as HTMLDivElement).cloneNode(true) as HTMLDivElement;
    toast.classList.add(type);
    (toast.querySelector('.title') as HTMLElement).textContent = title;
    (toast.querySelector('.message') as HTMLElement).textContent = message;

    // Remember where the user was, to hand focus back if they dismiss this toast from the keyboard.
    const returnFocus = deepActiveElement();

    const close = toast.querySelector('.close') as HTMLButtonElement;
    close.addEventListener('click', () => {
      this.dismiss(toast, returnFocus);
    });

    if (type === 'success') {
      toast.style.setProperty('--toast-duration', `${SUCCESS_DURATION_MS}ms`);
      toast.querySelector('.timer')
        ?.addEventListener('animationend', () => {
          this.dismiss(toast, returnFocus);
        });
    }

    stack.append(toast);
    if (!stack.matches(':popover-open')) {
      stack.showPopover();
    }

    this.announce(type, `${title}. ${message}`);
  }

  private dismiss(toast: HTMLElement, returnFocus: HTMLElement | null) {
    if (!toast.isConnected || toast.classList.contains('leaving')) {
      return;
    }

    const shadowRoot = this.initializeShadowRoot();
    const stack = shadowRoot.getElementById('stack') as HTMLDivElement;
    const hadFocus = toast.contains(shadowRoot.activeElement);

    let removed = false;
    const remove = () => {
      if (removed) {
        return;
      }

      removed = true;
      const next = (toast.nextElementSibling ?? toast.previousElementSibling) as HTMLElement | null;
      toast.remove();

      if (hadFocus) {
        const target = next?.querySelector<HTMLButtonElement>('.close')
          ?? (returnFocus?.isConnected && returnFocus.checkVisibility() ? returnFocus : null);
        target?.focus();
      }

      if (!stack.childElementCount && stack.matches(':popover-open')) {
        stack.hidePopover();
      }
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      remove();
      return;
    }

    toast.classList.add('leaving');
    toast.addEventListener('transitionend', remove, { once: true });
    setTimeout(remove, 300); // in case transitionend never fires (e.g. popup hidden mid-transition)
  }

  /** Announces only the toast's text (not its button names), at higher priority for errors. */
  private announce(type: ToastType, text: string) {
    const doc = document as Document & {
      ariaNotify?: (message: string, options?: { priority?: 'normal' | 'high'; }) => void;
    };
    if (typeof doc.ariaNotify === 'function') {
      doc.ariaNotify(text, { priority: type === 'error' ? 'high' : 'normal' });
      return;
    }

    const announcer = this.initializeShadowRoot().getElementById('announcer') as HTMLDivElement;
    announcer.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    // Clear then set on the next frame so repeating the same message is still announced.
    announcer.textContent = '';
    requestAnimationFrame(() => {
      announcer.textContent = text;
    });
  }
}

/** The focused element, looking through open shadow roots (document.activeElement stops at the host). */
function deepActiveElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** Shows a toast in the page's <toast-stack>. */
export function showToast(options: ToastOptions) {
  const stack = document.querySelector('toast-stack');
  if (!stack) {
    console.warn('Unable to find <toast-stack> element');
    return;
  }

  stack.show(options);
}

declare global {
  interface HTMLElementTagNameMap {
    'toast-stack': ToastStack;
  }
}

if (!customElements.get('toast-stack')) {
  customElements.define('toast-stack', ToastStack);
}

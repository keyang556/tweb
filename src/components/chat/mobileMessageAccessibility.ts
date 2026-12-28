import I18n from '@lib/langPack';

import {MOBILE_MESSAGE_PRIMARY, MOBILE_MESSAGE_DETAILS as DETAILS, mobileMessageIndependentSelector as independentSelector} from '@components/chat/mobileMessageTextRuns';
export {MOBILE_MESSAGE_PRIMARY, wrapMobileMessageTextRuns} from '@components/chat/mobileMessageTextRuns';

const MARKER = 'data-message-a11y-hidden';
const ARTICLE = '.bubble[role="article"][data-mid]:not(.is-date):not(.is-sponsored)';

const menuExclusions = [
  independentSelector, '.name', '.peer-title', '.reply', '.document', '.audio',
  '.attachment', '.webpage', '.reply-markup-button', '.bubble-view-button',
  '.bubble-beside-button', 'replies-element', 'reaction-element',
  '.bubble-service-button', '.code-header-button', '.bubbles-group-avatar'
].join(',');

/** A native button (not a role=button on the article) opens the existing menu.
 * Other controls remain siblings in the accessibility tree. */
export function getMobileMessagePrimary(article: HTMLElement) {
  return article.querySelector<HTMLButtonElement>(MOBILE_MESSAGE_PRIMARY);
}

export function mobileMessageMenuTarget(target: EventTarget | null): HTMLButtonElement | undefined {
  const element = target instanceof Element ? target : undefined;
  const article = element?.closest<HTMLElement>(ARTICLE);
  if(!article) return;
  const primary = getMobileMessagePrimary(article);
  if(!primary || article.closest('.bubbles.is-selecting')) return;
  if(primary.contains(element!)) return primary;
  const control = element!.closest(menuExclusions);
  return control && article.contains(control) ? undefined : primary;
}

export function openMobileMessageMenu(primary: HTMLButtonElement) {
  if(!primary.isConnected || primary.closest('.bubbles.is-selecting')) return;
  const article = primary.closest<HTMLElement>(ARTICLE);
  if(!article) return;
  const wrapper = article.querySelector<HTMLElement>('.bubble-content-wrapper') || article;
  const rect = wrapper.getBoundingClientRect();
  const win = primary.ownerDocument.defaultView || window;
  primary.dispatchEvent(new win.MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, button: 0,
    clientX: (rect.left + rect.right) / 2, clientY: (rect.top + rect.bottom) / 2
  }));
}

function restoreElement(element: Element) {
  if(!element.hasAttribute(MARKER)) return;
  const previous = element.getAttribute(MARKER);
  if(element.getAttribute('aria-hidden') === 'true') {
    if(previous === 'absent') element.removeAttribute('aria-hidden');
    else element.setAttribute('aria-hidden', previous!);
  }
  element.removeAttribute(MARKER);
}

export function restoreMobileMessageGrouping(article: HTMLElement) {
  article.querySelectorAll('[' + MARKER + ']').forEach(restoreElement);
}

function hideStatic(element: Element) {
  if(element.getAttribute('aria-hidden') === 'true') return;
  element.setAttribute(MARKER, element.getAttribute('aria-hidden') ?? 'absent');
  element.setAttribute('aria-hidden', 'true');
}

/** Suppress the duplicated static parts of the message, never an ancestor
 * of a control. Restore a branch before exposing a control added by a late
 * render, poll update, transcription or media download. */
export function syncMobileMessageGrouping(article: HTMLElement) {
  if(!getMobileMessagePrimary(article)) return;
  if(article.querySelector(DETAILS + '[aria-expanded="true"]')) {
    restoreMobileMessageGrouping(article);
    return;
  }
  const walk = (element: Element) => {
    if(element.matches(independentSelector)) {
      restoreElement(element);
      element.querySelectorAll('[' + MARKER + ']').forEach(restoreElement);
      return;
    }
    // A focused element and its ancestors cannot be hidden; likewise a
    // control's label (the entire independent control subtree is preserved).
    const focus = article.ownerDocument.activeElement;
    if(element.contains(focus) || element.querySelector(independentSelector)) {
      restoreElement(element);
      for(const child of Array.from(element.children)) walk(child);
      return;
    }
    hideStatic(element);
  };
  for(const child of Array.from(article.children)) walk(child);
}

export function setMobileMessageSummary(article: HTMLElement, summary: string, hasFormattedContent = false) {
  const wrapper = article.querySelector<HTMLElement>(':scope > .bubble-content-wrapper') || article;
  let primary = getMobileMessagePrimary(article);
  if(!primary) {
    primary = article.ownerDocument.createElement('button');
    primary.type = 'button';
    primary.className = 'sr-only message-a11y-mobile-primary';
    primary.setAttribute('aria-haspopup', 'menu');
    primary.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openMobileMessageMenu(primary!);
    });
    // The unread separator precedes the primary, and the visual controls follow it.
    const unread = wrapper.querySelector(':scope > .message-a11y-unread');
    if(unread) unread.after(primary);
    else wrapper.prepend(primary);
  }
  if(primary.getAttribute('aria-label') !== summary) primary.setAttribute('aria-label', summary);
  const hadFocus = article.ownerDocument.activeElement === article;
  article.removeAttribute('aria-label');
  article.removeAttribute('tabindex');
  article.querySelector(':scope > .message-a11y-heading')?.remove();
  let details = wrapper.querySelector<HTMLButtonElement>(DETAILS);
  if(hasFormattedContent && !details) {
    details = article.ownerDocument.createElement('button');
    details.type = 'button';
    details.className = 'sr-only message-a11y-mobile-details';
    details.setAttribute('aria-expanded', 'false');
    const update = () => {
      const expanded = details!.getAttribute('aria-expanded') === 'true';
      const text = I18n.format(expanded ? 'AccDescr.CollapseFormattedMessage' : 'AccDescr.ReadFormattedMessage', true);
      details!.textContent = text;
      syncMobileMessageGrouping(article);
    };
    details.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      details!.setAttribute('aria-expanded', String(details!.getAttribute('aria-expanded') !== 'true'));
      update();
    });
    primary.after(details);
    update();
  } else if(!hasFormattedContent) details?.remove();
  syncMobileMessageGrouping(article);
  if(hadFocus) primary.focus({preventScroll: true});
  return primary;
}

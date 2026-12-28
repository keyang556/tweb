import isImeKeyEvent from '@helpers/dom/isImeKeyEvent';
import I18n, {i18n} from '@lib/langPack';

const articleSelector = '.bubble[role="article"][data-mid]:not(.is-date):not(.is-sponsored)';
const unreadSelector = '.message-a11y-unread';

export function messageNavigationStops(history: HTMLElement): HTMLElement[] {
  return Array.from(history.querySelectorAll<HTMLElement>(articleSelector)).flatMap((article) => {
    if(article.closest('[hidden], [inert], [aria-hidden="true"]')) return [];
    const unread = article.querySelector<HTMLElement>(':scope > ' + unreadSelector);
    return unread ? [unread, article] : [article];
  });
}

export function updateUnreadMessageHeading(article: HTMLElement, unread: boolean) {
  const previous = article.querySelector<HTMLElement>(':scope > ' + unreadSelector);
  if(!unread) {
    previous?.remove();
    return;
  }
  if(previous) return;
  const heading = i18n('UnreadMessages');
  heading.classList.add('message-a11y-unread');
  heading.setAttribute('role', 'heading');
  heading.setAttribute('aria-level', '3');
  heading.tabIndex = -1;
  article.prepend(heading);
}

export function setMessageHeading(article: HTMLElement, title: string, summary: string) {
  let heading = article.querySelector<HTMLElement>(':scope > .message-a11y-heading');
  if(!heading) {
    heading = document.createElement('span');
    heading.classList.add('sr-only', 'message-a11y-heading');
    heading.setAttribute('role', 'heading');
    heading.setAttribute('aria-level', '4');
    article.append(heading);
  }
  heading.textContent = title;
  article.setAttribute('aria-label', summary);
}

function focusStop(stop: HTMLElement) {
  stop.focus({preventScroll: true});
  stop.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

/** Own unmodified vertical arrows only when a message or the unread delimiter has focus. */
export function attachMessageNavigation(history: HTMLElement, mobile: boolean, loadMore: (up: boolean) => void) {
  let selected: HTMLElement | undefined;
  let focusedArticle: HTMLElement | undefined;
  let pending: {from: HTMLElement, direction: number, requested: number} | undefined;
  const originalTabs = new WeakMap<HTMLElement, string | null>();
  const controls = (article: HTMLElement) => Array.from(article.querySelectorAll<HTMLElement>(
    'button, a[href], input, select, textarea, [tabindex]'
  )).filter((el) => !el.matches(unreadSelector) && el.closest(articleSelector) === article);

  const sync = () => {
    const stops = messageNavigationStops(history);
    const articles = stops.filter((el) => el.matches(articleSelector));
    if(focusedArticle && !focusedArticle.isConnected && history.ownerDocument.activeElement === history.ownerDocument.body) {
      const old = focusedArticle;
      focusedArticle = undefined;
      const replacement = articles.find((article) => article.dataset.mid === old.dataset.mid && article.dataset.peerId === old.dataset.peerId);
      if(replacement) {
        selected = replacement;
        focusStop(replacement);
      }
    }
    if(!selected || !articles.includes(selected)) {
      const unread = stops.find((el) => el.matches(unreadSelector));
      selected = unread?.closest<HTMLElement>(articleSelector) || articles[articles.length - 1];
    }
    for(const article of articles) {
      const active = mobile || article === selected;
      if(article.getAttribute('tabindex') !== String(active ? 0 : -1)) article.tabIndex = active ? 0 : -1;
      const delimiter = article.querySelector<HTMLElement>(':scope > ' + unreadSelector);
      if(delimiter && delimiter.tabIndex !== -1) delimiter.tabIndex = -1;
      // Preserve native poll roving tabindex and other controls' original semantics.
      if(mobile) continue;
      for(const control of controls(article)) {
        if(!active) {
          if(!originalTabs.has(control)) originalTabs.set(control, control.getAttribute('tabindex'));
          if(control.tabIndex !== -1) control.tabIndex = -1;
        } else if(originalTabs.has(control)) {
          const original = originalTabs.get(control);
          if(original === null) control.removeAttribute('tabindex');
          else control.setAttribute('tabindex', original!);
          originalTabs.delete(control);
        }
      }
    }
    if(pending) {
      const {from, direction} = pending;
      const next = stops[stops.indexOf(from) + direction];
      if(!from.isConnected || history.ownerDocument.activeElement !== from || Date.now() - pending.requested > 5000) pending = undefined;
      else if(next && next !== from && stops.includes(from)) {
        pending = undefined;
        focusStop(next);
      }
    }
  };

  const focus = (event: FocusEvent) => {
    const target = event.target as HTMLElement;
    const article = target.closest<HTMLElement>(articleSelector);
    if(article && history.contains(article)) {
      selected = article;
      focusedArticle = target === article ? article : undefined;
      sync();
    }
    if(pending && pending.from !== target) pending = undefined;
  };

  const keydown = (event: KeyboardEvent) => {
    if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      isImeKeyEvent(event) || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const target = event.target as HTMLElement;
    if(!target.matches(articleSelector + ',' + unreadSelector)) return;
    if(history.ownerDocument.getSelection()?.isCollapsed === false) return;
    event.preventDefault();
    event.stopPropagation();
    const stops = messageNavigationStops(history);
    const direction = event.key === 'ArrowUp' ? -1 : 1;
    const index = stops.indexOf(target);
    if(index < 0) return;
    const next = stops[index + direction];
    if(next) {
      pending = undefined;
      focusStop(next);
    } else if(!pending || pending.from !== target || pending.direction !== direction || Date.now() - pending.requested > 750) {
      pending = {from: target, direction, requested: Date.now()};
      loadMore(direction < 0);
    }
  };

  const leave = (event: FocusEvent) => {
    if(event.relatedTarget && !history.contains(event.relatedTarget as Node)) {
      focusedArticle = undefined;
      pending = undefined;
    }
  };
  history.addEventListener('focusout', leave);
  history.addEventListener('focusin', focus);
  history.addEventListener('keydown', keydown, true);
  // History pages, edits, and polls are mounted asynchronously. Never move focus
  // on arrival except for an explicit arrow at a pagination boundary.
  const observer = new MutationObserver(sync);
  observer.observe(history, {childList: true, subtree: true});
  sync();
  return () => {
    observer.disconnect();
    history.removeEventListener('focusout', leave);
    history.removeEventListener('focusin', focus);
    history.removeEventListener('keydown', keydown, true);
  };
}

export function messageDeliveryState(article: HTMLElement) {
  return article.classList.contains('is-sending') ? I18n.format('AccDescr.MessageSending', true) :
    article.classList.contains('is-error') ? I18n.format('AccDescr.MessageSendFailed', true) :
    article.classList.contains('is-read') ? I18n.format('AccDescr.MessageRead', true) :
    article.classList.contains('is-sent') ? I18n.format('AccDescr.MessageSent', true) : '';
}

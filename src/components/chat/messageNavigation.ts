import isImeKeyEvent from '@helpers/dom/isImeKeyEvent';
import I18n, {i18n} from '@lib/langPack';
import type {ReactionCount} from '@layer';
import type ReactionsElement from '@components/chat/reactions';
import {getMobileMessagePrimary, MOBILE_MESSAGE_PRIMARY, setMobileMessageSummary, syncMobileMessageGrouping, restoreMobileMessageGrouping} from '@components/chat/mobileMessageAccessibility';

const articleSelector = '.bubble[role="article"][data-mid]:not(.is-date):not(.is-sponsored)';
const unreadSelector = '.message-a11y-unread';
const dateSelector = '.bubble.is-date:not(.is-fake)[role="heading"]';
const stopSelector = [articleSelector, unreadSelector, dateSelector, MOBILE_MESSAGE_PRIMARY].join(',');

/** Touch screen reader gestures do not reliably dispatch DOM focus on mobile. */
export const usesFocusedHistoryReads = (a11y: boolean, mobile: boolean) => a11y && !mobile;

export function messageNavigationStops(history: HTMLElement): HTMLElement[] {
  return Array.from(history.querySelectorAll<HTMLElement>(articleSelector + ',' + dateSelector)).flatMap((element) => {
    if(element.closest('[hidden], [inert], [aria-hidden="true"]')) return [];
    if(element.matches(dateSelector)) return [element];
    const unread = element.querySelector<HTMLElement>(':scope > ' + unreadSelector);
    const primary = getMobileMessagePrimary(element) || element;
    return unread && !unread.closest('[hidden], [inert], [aria-hidden="true"]') ? [unread, primary] : [primary];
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

export function setMessageHeading(article: HTMLElement, title: string, summary: string, mobile = false, hasFormattedContent = false) {
  if(mobile) {
    setMobileMessageSummary(article, summary, hasFormattedContent);
    return;
  }
  let heading = article.querySelector<HTMLElement>(':scope > .message-a11y-heading');
  if(!heading) {
    heading = document.createElement('span');
    heading.classList.add('sr-only', 'message-a11y-heading');
    heading.setAttribute('role', 'heading');
    heading.setAttribute('aria-level', '4');
    article.append(heading);
  }
  if(heading.textContent !== title) heading.textContent = title;
  if(article.getAttribute('aria-label') !== summary) article.setAttribute('aria-label', summary);
}

/** Read the mounted message's authoritative reaction results, not visual counters,
 * avatar stacks, or synthetic zero-count paid-reaction buttons. The row owns
 * the correct message context even for grouped media and live updates. */
export function messageReactionCounts(article: HTMLElement): ReactionCount[] {
  const row = Array.from(article.querySelectorAll<ReactionsElement>('reactions-element')).find((element) =>
    element.closest('.bubble') === article && !element.closest('.reply') && element.getContext?.());
  return row?.getContext()?.reactions?.results || [];
}

export function messageReactionSummary(counts: ReactionCount[], customEmojiName: (id: DocId) => string | undefined = () => undefined) {
  const parts = counts.filter(({count}) => count > 0).map(({reaction, count}) => {
    const name = reaction._ === 'reactionEmoji' ? reaction.emoticon :
      reaction._ === 'reactionPaid' ? I18n.format('StarsReactionTitle', true) :
      reaction._ === 'reactionCustomEmoji' ?
        customEmojiName(reaction.document_id) || I18n.format('AccDescr.CustomEmojiReaction', true) : '';
    return name ? name + ' ' + count : '';
  }).filter(Boolean);
  return parts.length ? I18n.format('ReactionsTooltip', true, [parts.join(', ')]) : '';
}

export const DOCUMENT_A11Y_STATE_EVENT = 'document-a11y-state-change';

/** A file saved via the browser may not be retained in Web K's local cache.
 * Completion is based on the transfer promise, not the rounded displayed bytes. */
export function documentTransferState({cached, cacheable, complete, uploading}: {
  cached: boolean, cacheable: boolean, complete: boolean, uploading: boolean
}) {
  return I18n.format(complete ? (cached ? 'AccDescr.FileDownloaded' : 'AccDescr.FileTransferCompleted') :
    uploading ? 'AccDescr.FileUploading' :
    cached ? 'AccDescr.FileDownloaded' :
    cacheable ? 'AccDescr.FileNotDownloaded' : 'AccDescr.FileNotCached', true);
}

export function documentMessageSummary(doc: HTMLElement) {
  return [
    doc.querySelector('.document-name')?.textContent?.trim(),
    doc.dataset.a11yFileSize,
    doc.dataset.a11yFileState
  ].filter(Boolean).join(', ');
}

function focusStop(stop: HTMLElement) {
  stop.focus({preventScroll: true});
  const scrollTarget = stop.matches(MOBILE_MESSAGE_PRIMARY) ? stop.closest<HTMLElement>(articleSelector) || stop : stop;
  scrollTarget.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

/** Own unmodified navigation keys only on history, message or delimiter focus. */
export function attachMessageNavigation(history: HTMLElement, mobile: boolean, loadMore: (up: boolean) => void, onMessageFocus: (article: HTMLElement) => void = () => {}) {
  let selected: HTMLElement | undefined;
  let focusedArticle: HTMLElement | undefined;
  let pending: {from: HTMLElement, direction: number, requested: number} | undefined;
  const originalTabs = new WeakMap<HTMLElement, string | null>();
  const preparedMobile = new WeakSet<HTMLElement>();
  const dirtyMobile = new Set<HTMLElement>();
  const controls = (article: HTMLElement) => Array.from(article.querySelectorAll<HTMLElement>(
    'button, a[href], input, select, textarea, [tabindex]'
  )).filter((el) => !el.matches(unreadSelector) && el.closest(articleSelector) === article);

  const sync = () => {
    const stops = messageNavigationStops(history);
    const articles = Array.from(history.querySelectorAll<HTMLElement>(articleSelector)).filter((article) => !article.closest('[hidden], [inert], [aria-hidden="true"]'));
    if(focusedArticle && !focusedArticle.isConnected && history.ownerDocument.activeElement === history.ownerDocument.body) {
      const old = focusedArticle;
      focusedArticle = undefined;
      const replacement = articles.find((article) => article.dataset.mid === old.dataset.mid && article.dataset.peerId === old.dataset.peerId);
      if(replacement) {
        selected = getMobileMessagePrimary(replacement) || replacement;
        focusStop(selected);
      }
    }
    if(!selected || !stops.includes(selected)) {
      const unread = stops.find((el) => el.matches(unreadSelector));
      const last = articles[articles.length - 1];
      selected = unread || (last && (getMobileMessagePrimary(last) || last)) || stops[stops.length - 1];
    }
    for(const stop of stops) {
      if(stop.matches(articleSelector) || stop.matches(MOBILE_MESSAGE_PRIMARY)) continue;
      const tabIndex = mobile || stop === selected ? 0 : -1;
      if(stop.getAttribute('tabindex') !== String(tabIndex)) stop.tabIndex = tabIndex;
    }
    for(const article of articles) {
      const primary = mobile && getMobileMessagePrimary(article);
      if(primary) {
        if(article.hasAttribute('tabindex')) article.removeAttribute('tabindex');
        if(primary.tabIndex !== 0) primary.tabIndex = 0;
        if(!preparedMobile.has(article) || dirtyMobile.has(article)) {
          preparedMobile.add(article);
          dirtyMobile.delete(article);
          syncMobileMessageGrouping(article);
        }
        continue;
      }
      const active = mobile || article === selected;
      if(article.getAttribute('tabindex') !== String(active ? 0 : -1)) article.tabIndex = active ? 0 : -1;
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
    dirtyMobile.clear();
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
    const delimiter = target.closest<HTMLElement>(dateSelector + ',' + unreadSelector);
    const article = target.closest<HTMLElement>(articleSelector);
    if(delimiter && history.contains(delimiter)) {
      selected = delimiter;
      focusedArticle = undefined;
      sync();
    } else if(article && history.contains(article)) {
      const primary = getMobileMessagePrimary(article);
      selected = primary || article;
      focusedArticle = target === article || target === primary ? article : undefined;
      if(mobile) dirtyMobile.add(article);
      sync();
      onMessageFocus(article);
    }
    if(pending && pending.from !== target) pending = undefined;
  };

  const keydown = (event: KeyboardEvent) => {
    if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      isImeKeyEvent(event) || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const target = event.target as HTMLElement;
    if(target !== history && !target.matches(stopSelector)) return;
    if(history.ownerDocument.getSelection()?.isCollapsed === false) return;
    event.preventDefault();
    event.stopPropagation();
    const stops = messageNavigationStops(history);
    const direction = event.key === 'ArrowUp' || event.key === 'Home' ? -1 : 1;
    if(!stops.length) return;
    if(event.key === 'Home' || event.key === 'End') {
      const boundary = stops[direction < 0 ? 0 : stops.length - 1];
      if(boundary !== target) {
        pending = undefined;
        focusStop(boundary);
        return;
      }
      // Repeated Home/End at a rendered boundary requests the adjacent page,
      // rather than loading an unbounded history just to find its end.
    } else if(target === history) {
      pending = undefined;
      focusStop(selected && stops.includes(selected) ? selected : stops[direction < 0 ? stops.length - 1 : 0]);
      return;
    }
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
  const observer = new MutationObserver((records) => {
    if(mobile) for(const record of records) {
      const element = record.target instanceof Element ? record.target : record.target.parentElement;
      const article = element?.closest<HTMLElement>(articleSelector);
      if(article && history.contains(article)) dirtyMobile.add(article);
    }
    sync();
  });
  observer.observe(history, {childList: true, subtree: true, attributes: mobile,
    ...(mobile ? {attributeFilter: ['role', 'tabindex', 'href', 'data-text-link', 'data-message-a11y-preserve', 'contenteditable', 'aria-live']} : {})});
  sync();
  return () => {
    observer.disconnect();
    if(mobile) for(const article of Array.from(history.querySelectorAll<HTMLElement>(articleSelector))) restoreMobileMessageGrouping(article);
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

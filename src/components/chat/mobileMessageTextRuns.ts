export const MOBILE_MESSAGE_PRIMARY = '.message-a11y-mobile-primary';
export const MOBILE_MESSAGE_DETAILS = '.message-a11y-mobile-details';

// This is deliberately inclusive. Keep native and custom controls, links,
// meaningful image descriptions, live status, and embedded interactive media.
export const mobileMessageIndependentSelector = [
  MOBILE_MESSAGE_PRIMARY, MOBILE_MESSAGE_DETAILS, '.message-a11y-unread',
  'button', 'a', 'area[href]', 'input', 'select', 'textarea', 'label', 'summary',
  'video[controls]', 'audio[controls]', 'iframe', 'object', 'embed',
  '[tabindex]', '[data-text-link]', '[aria-haspopup]', '[contenteditable]:not([contenteditable="false"])',
  '[role="button"]', '[role="link"]', '[role="radio"]', '[role="checkbox"]',
  '[role="slider"]', '[role="switch"]', '[role="menuitem"]', '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]', '[role="option"]', '[role="tab"]', '[role="textbox"]',
  '[role="combobox"]', '[role="spinbutton"]', '[role="treeitem"]',
  '[role="alert"]', '[role="status"]', '[role="progressbar"]', '[aria-live]',
  '[role="img"]', 'img[alt]:not([alt=""]):not(.emoji)', '[data-message-a11y-preserve]',
  '[data-checklist-item-id]', '[data-poll-option-idx]'
].join(',');

/** Wrap plain text runs before the renderer owns them. This makes static text
 * beside a real link independently suppressible, without moving a mounted
 * renderer's text nodes or hiding the link. */
export function wrapMobileMessageTextRuns(fragment: DocumentFragment) {
  const walk = (parent: ParentNode) => {
    for(const node of Array.from(parent.childNodes)) {
      if(node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const span = fragment.ownerDocument.createElement('span');
        span.setAttribute('data-message-a11y-static', '');
        node.replaceWith(span);
        span.append(node);
      } else if(node instanceof Element && !node.matches(mobileMessageIndependentSelector + ',[aria-hidden="true"],script,style,svg,canvas')) {
        walk(node);
      }
    }
  };
  walk(fragment);
}


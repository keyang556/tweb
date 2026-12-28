// @vitest-environment ./src/tests/domEnv.ts
import {afterEach, expect, it, vi} from 'vitest';
import {
  setMobileMessageSummary, syncMobileMessageGrouping, restoreMobileMessageGrouping,
  wrapMobileMessageTextRuns, mobileMessageMenuTarget
} from '@components/chat/mobileMessageAccessibility';
import {attachMessageNavigation, messageNavigationStops, setMessageHeading, updateUnreadMessageHeading} from '@components/chat/messageNavigation';

vi.mock('@lib/langPack', () => ({
  default: {format: (key: string) => key},
  i18n: (key: string) => Object.assign(document.createElement('span'), {textContent: key})
}));

function makeArticle(mid: number, content: string) {
  const article = document.createElement('div');
  article.className = 'bubble';
  article.setAttribute('role', 'article');
  article.dataset.mid = '' + mid;
  article.dataset.peerId = '1';
  article.tabIndex = 0;
  article.innerHTML = '<div class="bubble-content-wrapper">' + content + '</div>';
  article.scrollIntoView = vi.fn();
  return article;
}
afterEach(() => document.body.replaceChildren());

it('exposes a single native message focus and opens the same message context menu', () => {
  const article = makeArticle(1, '<p class="body">Hello</p><span class="time">12:34</span>');
  document.body.append(article);
  updateUnreadMessageHeading(article, true);
  const unread = article.querySelector<HTMLElement>('.message-a11y-unread')!;
  const primary = setMobileMessageSummary(article, 'Alice, Hello, 12:34');
  expect(article.hasAttribute('tabindex')).toBe(false);
  expect(article.hasAttribute('aria-label')).toBe(false);
  expect(primary.tagName).toBe('BUTTON');
  expect(primary.getAttribute('aria-label')).toBe('Alice, Hello, 12:34');
  expect(primary.getAttribute('aria-haspopup')).toBe('menu');
  expect(article.querySelector('.body')?.getAttribute('aria-hidden')).toBe('true');
  expect(article.querySelector('.time')?.getAttribute('aria-hidden')).toBe('true');
  expect(primary.closest('[aria-hidden="true"]')).toBeNull();
  expect(messageNavigationStops(document.body)).toEqual([unread, primary]);
  const menu = vi.fn((event: Event) => expect(event.target).toBe(primary));
  article.addEventListener('contextmenu', menu);
  primary.click();
  expect(menu).toHaveBeenCalledTimes(1);
  expect(mobileMessageMenuTarget(article.querySelector('.body'))).toBe(primary);
});

it('keeps attachments, links and poll controls independently accessible, including -1 roving options', () => {
  const article = makeArticle(1, '<p><span class="text">Message</span><a href="#url">Link</a></p>' +
    '<div class="document"><button class="download">Download</button><span class="size">Size</span></div>' +
    '<div class="poll"><div role="radio" tabindex="0">First</div><div role="radio" tabindex="-1">Second</div></div>');
  document.body.append(article);
  const primary = setMobileMessageSummary(article, 'Message with file and poll');
  for(const control of article.querySelectorAll<HTMLElement>('button, a, [role="radio"]')) {
    expect(control.closest('[aria-hidden="true"]')).toBeNull();
  }
  expect(article.querySelector('.text')?.getAttribute('aria-hidden')).toBe('true');
  expect(article.querySelector('.size')?.getAttribute('aria-hidden')).toBe('true');
  const download = article.querySelector<HTMLButtonElement>('.download')!;
  expect(mobileMessageMenuTarget(download)).toBeUndefined();
  expect(mobileMessageMenuTarget(primary)).toBe(primary);
  expect(article.querySelectorAll('[role="radio"]')[1].getAttribute('tabindex')).toBe('-1');
});

it('restores previously hidden parent branches as soon as dynamic controls appear and does not erase upstream hidden state', async() => {
  const article = makeArticle(1, '<div class="async"><span>Text</span></div><span aria-hidden="true" class="original">Original hidden</span>');
  const history = document.createElement('div');
  history.append(article);
  document.body.append(history);
  const primary = setMobileMessageSummary(article, 'Message');
  const detach = attachMessageNavigation(history, true, vi.fn());
  const async = article.querySelector<HTMLElement>('.async')!;
  expect(async.getAttribute('aria-hidden')).toBe('true');
  const control = document.createElement('button');
  control.textContent = 'Download';
  async.append(control);
  await Promise.resolve();
  expect(control.closest('[aria-hidden="true"]')).toBeNull();
  expect(async.hasAttribute('aria-hidden')).toBe(false);
  expect(messageNavigationStops(history)).toEqual([primary]);
  restoreMobileMessageGrouping(article);
  expect(article.querySelector('.original')?.getAttribute('aria-hidden')).toBe('true');
  detach();
});

it('wraps plain text before mounting without wrapping independent control labels', () => {
  const fragment = document.createDocumentFragment();
  const p = document.createElement('p');
  p.innerHTML = 'Before <a href="#one">link</a> after';
  fragment.append(p);
  wrapMobileMessageTextRuns(fragment);
  expect(p.textContent).toBe('Before link after');
  expect(p.querySelectorAll('[data-message-a11y-static]')).toHaveLength(2);
  expect(p.querySelector('a')?.firstChild?.nodeType).toBe(Node.TEXT_NODE);
  const article = makeArticle(1, '');
  article.querySelector('.bubble-content-wrapper')!.append(fragment);
  document.body.append(article);
  setMobileMessageSummary(article, 'Before link after');
  for(const span of p.querySelectorAll('[data-message-a11y-static]')) expect(span.getAttribute('aria-hidden')).toBe('true');
  expect(p.querySelector('a')?.closest('[aria-hidden="true"]')).toBeNull();
});

it('keeps formatted message content available on demand and preserves independent controls', () => {
  const article = makeArticle(1, '<div class="rich"><h3>Heading</h3><p>Long paragraph</p><button>Open link</button></div>');
  document.body.append(article);
  const primary = setMobileMessageSummary(article, 'Summary', true);
  const details = article.querySelector<HTMLButtonElement>('.message-a11y-mobile-details')!;
  expect(details.getAttribute('aria-expanded')).toBe('false');
  expect(article.querySelector('h3')?.getAttribute('aria-hidden')).toBe('true');
  details.click();
  expect(details.getAttribute('aria-expanded')).toBe('true');
  expect(article.querySelector('h3')?.closest('[aria-hidden="true"]')).toBeNull();
  details.click();
  expect(article.querySelector('h3')?.getAttribute('aria-hidden')).toBe('true');
  expect(primary.nextElementSibling).toBe(details);
});

it('navigates whole messages on mobile without taking keys from nested controls, and keeps the desktop heading unchanged', () => {
  const first = makeArticle(1, '<p>One</p><button>Download</button>');
  const second = makeArticle(2, '<p>Two</p>');
  const history = document.createElement('div');
  history.append(first, second);
  document.body.append(history);
  const primary = setMobileMessageSummary(first, 'One');
  const next = setMobileMessageSummary(second, 'Two');
  const detach = attachMessageNavigation(history, true, vi.fn());
  primary.focus();
  primary.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, cancelable: true}));
  expect(document.activeElement).toBe(next);
  const download = first.querySelector<HTMLButtonElement>('button:not(.message-a11y-mobile-primary)')!;
  download.focus();
  const key = new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, cancelable: true});
  download.dispatchEvent(key);
  expect(key.defaultPrevented).toBe(false);
  const desktop = makeArticle(3, '<p>Three</p>');
  setMessageHeading(desktop, 'Alice', 'Alice, Three');
  expect(desktop.querySelector('[role="heading"]')?.textContent).toBe('Alice');
  expect(desktop.querySelector('.message-a11y-mobile-primary')).toBeNull();
  expect(desktop.getAttribute('aria-label')).toBe('Alice, Three');
  detach();
});

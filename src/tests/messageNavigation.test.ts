// @vitest-environment ./src/tests/domEnv.ts
import {afterEach, expect, it, vi} from 'vitest';
import {attachMessageNavigation, messageNavigationStops, setMessageHeading, updateUnreadMessageHeading} from '@components/chat/messageNavigation';

vi.mock('@lib/langPack', () => ({
  default: {format: (key: string) => key},
  i18n: (key: string) => Object.assign(document.createElement('span'), {textContent: key})
}));

function setup(mobile = false) {
  const history = document.createElement('div');
  const make = (mid: number) => {
    const article = document.createElement('div');
    article.className = 'bubble';
    article.dataset.mid = String(mid);
    article.dataset.peerId = '1';
    article.setAttribute('role', 'article');
    const download = document.createElement('button');
    download.textContent = 'Download';
    const poll = document.createElement('div');
    poll.setAttribute('role', 'radio');
    poll.tabIndex = 0;
    const radio2 = document.createElement('div');
    radio2.setAttribute('role', 'radio');
    radio2.tabIndex = -1;
    article.append(download, poll, radio2);
    article.scrollIntoView = vi.fn();
    return {article, download, poll, radio2};
  };
  const first = make(1);
  const second = make(2);
  history.append(first.article, second.article);
  document.body.append(history);
  updateUnreadMessageHeading(second.article, true);
  const unread = second.article.querySelector<HTMLElement>('.message-a11y-unread')!;
  unread.scrollIntoView = vi.fn();
  const load = vi.fn();
  const detach = attachMessageNavigation(history, mobile, load);
  return {history, first, second, unread, load, detach, make};
}

const press = (target: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...init});
  target.dispatchEvent(event);
  return event.defaultPrevented;
};
afterEach(() => document.body.replaceChildren());

it('walks whole messages and the unread heading, preserving independent poll/download controls', () => {
  const {first, second, unread, detach} = setup();
  first.article.focus();
  expect(first.article.tabIndex).toBe(0);
  expect(first.download.tabIndex).toBe(0);
  expect(first.poll.tabIndex).toBe(0);
  expect(first.radio2.tabIndex).toBe(-1);
  expect(second.article.tabIndex).toBe(-1);
  expect(second.download.tabIndex).toBe(-1);
  expect(press(first.article, 'ArrowDown')).toBe(true);
  expect(document.activeElement).toBe(unread);
  expect(unread.getAttribute('aria-level')).toBe('3');
  expect(press(unread, 'ArrowDown')).toBe(true);
  expect(document.activeElement).toBe(second.article);
  expect(second.download.tabIndex).toBe(0);
  expect(second.poll.tabIndex).toBe(0);
  expect(second.radio2.tabIndex).toBe(-1);
  expect(press(second.poll, 'ArrowDown')).toBe(false);
  expect(press(second.article, 'ArrowUp', {shiftKey: true})).toBe(false);
  expect(press(second.article, 'ArrowUp')).toBe(true);
  expect(document.activeElement).toBe(unread);
  detach();
});

it('requests older history at a boundary and focuses its arrival only while the opener is focused', async() => {
  const {first, history, load, make, detach} = setup();
  first.article.focus();
  expect(press(first.article, 'ArrowUp')).toBe(true);
  expect(load).toHaveBeenCalledWith(true);
  const older = make(0);
  history.prepend(older.article);
  await Promise.resolve();
  expect(document.activeElement).toBe(older.article);
  detach();
});

it('keeps mobile messages and independent controls accessible', () => {
  const {history, first, second, unread, detach} = setup(true);
  expect(messageNavigationStops(history)).toEqual([first.article, unread, second.article]);
  expect(first.article.tabIndex).toBe(0);
  expect(second.article.tabIndex).toBe(0);
  expect(first.download.tabIndex).toBe(0);
  expect(second.poll.tabIndex).toBe(0);
  detach();
});

it('keeps the sender heading distinct from the message summary', () => {
  const {first, detach} = setup();
  setMessageHeading(first.article, 'Alice', 'Alice, reply to Bob, new text, original message: old text');
  setMessageHeading(first.article, 'Alice', 'Alice, updated text');
  expect(first.article.querySelectorAll('[role="heading"][aria-level="4"]')).toHaveLength(1);
  expect(first.article.getAttribute('aria-label')).toBe('Alice, updated text');
  expect(first.article.querySelector('[role="heading"]')?.textContent).toBe('Alice');
  detach();
});

# Issue 711 experiment

This branch is an **unofficial test build**, based on Web K's master at
`a62e2157505cdb518848486f0bc50701fa5e66dc`. It is intended for private development testing only, not general distribution.
The preview uses standard Telegram data centers and the upstream repository's
existing sample app credentials, which are restricted by Telegram to testing.
Sign in yourself using a dedicated test account if possible. Do not enter
private messages or files while testing experimental code. To use test data
centers explicitly, append `?test=1`; random fixed-code test accounts are
no longer generally available. Obtain your own API ID for public distribution.

With Keyboard and Screen Reader Support enabled:

- The history retains native article semantics, with level-four sender headings,
  level-three date/unread headings, and an accessible message summary.
- Up/Down on a focused message or unread delimiter moves one whole message at a
  time; the normal history loader handles a page boundary. Modified arrows,
  input methods, selection, poll controls and other nested controls retain
  their existing behavior.
- On desktops only the active message and its original controls are in the
  sequential tab order. Mobile keeps all independent controls in the tab order.
- Current message content precedes the original reply preview. File size,
  transfer state, pinned/edited state and delivery state are included where
  available. File progress announcements are limited to the focused transfer.
- Rich message structure and original native poll/attachment controls remain.
  No new message transport, network calls for downloading files, or UI mode is
  introduced. With the accessibility layer off, message navigation is unchanged.

## Build and test

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run src/tests/messageNavigation.test.ts src/tests/keyboardFocusGuard.test.ts
pnpm exec tsc --noEmit
pnpm run generate-changelog
pnpm exec vite build
pnpm run check-bundle
```

Vite does not copy the public directory (Web K's server serves it as a fallback).
For a standalone static deployment, provide the fixed public assets alongside
the built output, while preserving the newly generated index and chunks.

Manual NVDA (browse and focus mode) and TalkBack testing on an actual test-account
conversation, including mixed-media messages, rich content and asynchronously
loaded replies, is still required. This experiment is not a claim that the
upstream issue has been resolved.

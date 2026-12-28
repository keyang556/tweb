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
- Up/Down on history, message, date or unread delimiter moves through the real
  date headings, unread separator, and whole messages in order. Home/End goes to
  the first/last rendered stop; repeated presses at the boundary use the normal
  history loader (no unbounded history fetch). Modified arrows,
  input methods, selection, poll controls and other nested controls retain
  their existing behavior.
- On desktops only the active stop and that message's original controls are in the
  sequential tab order. Mobile exposes one native action button with the full
  message summary, suppresses duplicate static content, and retains independent
  native/custom links, download, poll and media controls. Activating the message
  button (TalkBack/VoiceOver default action) and long-pressing its ordinary
  message surface route to Web K's existing context menu. Rich formatted content
  can be expanded on demand; alternative translated text remains readable.
- Desktop accessibility mode advances Telegram's cumulative inbox read cursor
  only through a focused message, not through other visible messages or a date/
  unread separator. Mention/reaction reads follow that message too. Mobile retains
  the viewport fallback because touch screen reader focus is not reliably DOM focus.
- Current message content precedes the original reply preview. File size,
  transfer state, pinned/edited state and delivery state are included where
  available. Reaction emoji and counts are appended to the message summary,
  updated when reactions change, with custom emoji alternatives and paid-star
  counts. Reaction operations remain in the existing UI; no extra tab stops.
  File summaries use the exact total size, not hidden layout placeholders.
  Transfer completion is distinguished from browser cache availability for
  large files; progress announcements are limited to the focused transfer.
- Stage-one metadata includes duration and played status for voice/round video,
  expanded transcription, poll type/status/voter count (never reveal hidden
  results), album counts, member tags, via-bot, views/replies/forwards, author
  signature, scheduled state and spoiler hints. Keyboard operations are unchanged.
- Rich message structure and original native poll/attachment controls remain.
  No new message transport, network calls for downloading files, or UI mode is
  introduced. With the accessibility layer off, message navigation is unchanged.

## Build and test

```sh
pnpm install --frozen-lockfile
pnpm exec vitest run src/tests/messageNavigation.test.ts src/tests/mobileMessageAccessibility.test.ts src/tests/messageAccessibilityDetails.test.ts src/tests/keyboardFocusGuard.test.ts src/tests/chatBubblesNavigation.test.ts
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

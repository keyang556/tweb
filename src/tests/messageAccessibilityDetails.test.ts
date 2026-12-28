// @vitest-environment ./src/tests/domEnv.ts
import {afterEach, expect, it, vi} from 'vitest';
import type {Message, MessageMedia, Poll, PollResults} from '@layer';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
import {
  accessibleAlbumDetails, accessibleDuration, accessibleMessageCounters,
  accessibleMessageDetails, accessiblePollDetails, accessibleScheduledDate, visibleVoiceTranscript
} from '@components/chat/messageAccessibilityDetails';

vi.mock('@lib/langPack', () => ({
  default: {format: (key: string, _plain: boolean, args: (string | number)[]) => [key, ...args].join(':')}
}));

const message = (overrides: Partial<Message.message> = {}): Message.message => ({
  _: 'message', id: 1, peer_id: {_: 'peerUser', user_id: 1}, date: 1,
  pFlags: {}, message: '', ...overrides
});
const poll = (flags: Poll['pFlags'] = {}): Poll => ({
  _: 'poll', id: '1', question: {_: 'textWithEntities', text: 'Question', entities: []},
  answers: [], hash: '0', pFlags: flags
});
const results = (total_voters?: number): PollResults => ({_: 'pollResults', pFlags: {}, total_voters});

afterEach(() => document.body.replaceChildren());

it('distinguishes public, anonymous, quiz, closed and multiple-choice polls without repeating the question', () => {
  expect(accessiblePollDetails({poll: poll({public_voters: true, multiple_choice: true}), results: results(3)}))
  .toEqual(['AccDescr.PublicPoll', 'AccDescr.PollMultipleAnswers', 'Chat.Poll.MembersVoted:3']);
  expect(accessiblePollDetails({poll: poll({quiz: true, closed: true}), results: results(5)}))
  .toEqual(['Chat.Poll.Type.AnonymousQuiz', 'Chat.Poll.Type.Closed', 'Chat.Quiz.MembersAnswered:5']);
});

it('does not announce hidden results or unknown totals and reports voted state', () => {
  const hidden = poll({hide_results_until_close: true});
  hidden.chosenIndexes = [0];
  expect(accessiblePollDetails({poll: hidden, results: results(42)}))
  .toEqual(['Chat.Poll.Type.Anonymous', 'AccDescr.PollResultsHidden', 'AccDescr.PollVoted']);
  expect(accessiblePollDetails({poll: poll(), results: results()})).toEqual(['Chat.Poll.Type.Anonymous']);
  expect(accessiblePollDetails({poll: poll({closed: true}), results: results(0)}))
  .toEqual(['Chat.Poll.Type.Anonymous', 'Chat.Poll.Type.Closed', 'Chat.Poll.TotalVotesResultEmpty']);
});

it('describes voice note duration, playback and expanded transcription without exposing spoiler text', () => {
  const media: MessageMedia.messageMediaDocument = {
    _: 'messageMediaDocument', pFlags: {voice: true},
    document: {_: 'document', id: '1', access_hash: '0', file_reference: [], date: 1,
      dc_id: 1, pFlags: {}, type: 'voice', attributes: [{_: 'documentAttributeAudio', duration: 62, pFlags: {voice: true}}]}
  };
  const voice = message({media, pFlags: {media_unread: true}});
  expect(accessibleMessageDetails(voice, {transcript: 'Hello'}))
  .toEqual(['AccDescr.MediaDuration:Minutes:1 Seconds:2', 'AccDescr.MediaNotPlayed', 'AccDescr.VoiceTranscript:Hello']);
  expect(accessibleMessageDetails(voice, {mediaUnread: false})).toContain('AccDescr.MediaPlayed');
  expect(accessibleMessageDetails({...voice, media: {...media, pFlags: {voice: true, spoiler: true}}}, {transcript: 'Hidden'}))
  .not.toContain('AccDescr.VoiceTranscript:Hidden');
});

it('counts grouped photos, videos and files, and does not invent a count for incomplete single-item albums', () => {
  const photo = message({media: {_: 'messageMediaPhoto', pFlags: {}}});
  const video = message({media: {_: 'messageMediaDocument', pFlags: {video: true}, document: {
    _: 'document', id: '2', access_hash: '0', file_reference: [], date: 1, dc_id: 1, attributes: [], pFlags: {}, type: 'video'}}});
  const file = message({media: {_: 'messageMediaDocument', pFlags: {}, document: {
    _: 'document', id: '3', access_hash: '0', file_reference: [], date: 1, dc_id: 1, attributes: [], pFlags: {}}}});
  expect(accessibleAlbumDetails([photo, photo, video, file])).toEqual(['Photos:2', 'Videos:1', 'Files:1']);
  expect(accessibleAlbumDetails([photo])).toEqual([]);
});

it('uses exact channel counters and distinguishes scheduled-until-online from the sentinel date', () => {
  expect(accessibleMessageCounters(message({
    views: 1234, forwards: 3, post_author: 'Author',
    replies: {_: 'messageReplies', pFlags: {comments: true}, replies: 9, replies_pts: 1}
  }))).toEqual(['Views:1234', 'Comments:9', 'SharesTooltip:3', 'AccDescr.MessageAuthor:Author']);
  expect(accessibleScheduledDate(message({pFlags: {is_scheduled: true}, date: SEND_WHEN_ONLINE_TIMESTAMP}), '2038'))
  .toBe('MessageScheduledUntilOnline');
  expect(accessibleScheduledDate(message({pFlags: {is_scheduled: true}}), 'Tomorrow')).toBe('Chat.Date.ScheduledFor:Tomorrow');
  expect(accessibleDuration(3600)).toBe('Hours:1');
  expect(accessibleDuration(undefined)).toBe('');
});

it('never reads a collapsed, hidden, pending or failed transcription', () => {
  const bubble = document.createElement('div');
  bubble.innerHTML = '<div class="audio-transcribed-text hide">Private text</div>';
  expect(visibleVoiceTranscript(bubble)).toBe('');
  const transcript = bubble.firstElementChild!;
  transcript.classList.remove('hide');
  transcript.setAttribute('aria-busy', 'true');
  expect(visibleVoiceTranscript(bubble)).toBe('');
  transcript.setAttribute('aria-busy', 'false');
  expect(visibleVoiceTranscript(bubble)).toBe('Private text');
  transcript.setAttribute('hidden', '');
  expect(visibleVoiceTranscript(bubble)).toBe('');
});

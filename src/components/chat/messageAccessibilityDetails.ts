import type {Message, Poll, PollResults, DocumentAttribute} from '@layer';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
import I18n, {LangPackKey} from '@lib/langPack';

const label = (key: LangPackKey, ...args: (string | number)[]) => I18n.format(key, true, args);
const validCount = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

export type AccessiblePollSnapshot = {poll: Poll, results: PollResults};

export function accessiblePollDetails({poll, results}: AccessiblePollSnapshot) {
  const flags = poll.pFlags;
  const parts = [
    label(flags.quiz ? (flags.public_voters ? 'AccDescr.PublicQuiz' : 'Chat.Poll.Type.AnonymousQuiz') :
      (flags.public_voters ? 'AccDescr.PublicPoll' : 'Chat.Poll.Type.Anonymous'))
  ];
  if(flags.multiple_choice) parts.push(label('AccDescr.PollMultipleAnswers'));
  if(flags.closed) parts.push(label('Chat.Poll.Type.Closed'));
  // Telegram can hide result information until closure. Never expose it through
  // the message's name, even when the API returned a cached result.
  if(flags.hide_results_until_close && !flags.closed && !flags.creator) {
    parts.push(label('AccDescr.PollResultsHidden'));
  } else if(validCount(results.total_voters)) {
    parts.push(results.total_voters ? label(flags.quiz ? 'Chat.Quiz.MembersAnswered' : 'Chat.Poll.MembersVoted', results.total_voters) :
      label(flags.closed ? 'Chat.Poll.TotalVotesResultEmpty' : 'Chat.Poll.TotalVotesEmpty'));
  }
  if(poll.chosenIndexes?.length || results.results?.some((r) => r.pFlags.chosen)) {
    parts.push(label('AccDescr.PollVoted'));
  }
  return parts;
}

export function accessibleDuration(seconds?: number) {
  if(typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.max(1, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total % 3600 / 60);
  const secs = total % 60;
  return [hours && label('Hours', hours), minutes && label('Minutes', minutes),
    secs && label('Seconds', secs)].filter(Boolean).join(' ');
}

export function accessibleAlbumDetails(messages: Message.message[]) {
  if(messages.length < 2) return [];
  let photos = 0, videos = 0, files = 0;
  for(const {media} of messages) {
    if(media?._ === 'messageMediaPhoto') photos++;
    else if(media?._ === 'messageMediaDocument' && media.document?._ === 'document') {
      if(media.document.type === 'video' || media.pFlags.video) videos++;
      else files++;
    }
  }
  return [photos && label('Photos', photos), videos && label('Videos', videos), files && label('Files', files)].filter(Boolean) as string[];
}

/** Additional visible message metadata, not a second rendering of the body. */
export function accessibleMessageDetails(message: Message.message, options: {
  poll?: AccessiblePollSnapshot,
  grouped?: Message.message[],
  transcript?: string,
  mediaUnread?: boolean,
  sensitive?: boolean
} = {}) {
  const parts: string[] = [];
  const media = message.media;
  const mediaSpoiler = (media?._ === 'messageMediaPhoto' || media?._ === 'messageMediaDocument') && media.pFlags.spoiler;
  const textSpoiler = (message.totalEntities || message.entities)?.some((entity) => entity._ === 'messageEntitySpoiler');
  if(mediaSpoiler || textSpoiler || options.sensitive) parts.push(label('AccDescr.MessageSpoiler'));
  if(options.grouped?.length) parts.push(...accessibleAlbumDetails(options.grouped));

  if(media?._ === 'messageMediaPoll') parts.push(...accessiblePollDetails(options.poll || media));
  else if(media?._ === 'messageMediaDocument' && media.document?._ === 'document' && !options.grouped?.length) {
    const doc = media.document;
    const audio = doc.attributes?.find((attribute): attribute is DocumentAttribute.documentAttributeAudio =>
      attribute._ === 'documentAttributeAudio');
    const video = doc.attributes?.find((attribute): attribute is DocumentAttribute.documentAttributeVideo =>
      attribute._ === 'documentAttributeVideo');
    const voice = doc.type === 'voice' || media.pFlags.voice || audio?.pFlags.voice;
    const round = doc.type === 'round' || media.pFlags.round || video?.pFlags.round_message;
    const duration = accessibleDuration(doc.duration ?? audio?.duration ?? video?.duration);
    if(duration && (voice || round || doc.type === 'video' || doc.type === 'audio' || doc.type === 'gif' || media.pFlags.video || audio || video)) {
      parts.push(label('AccDescr.MediaDuration', duration));
    }
    if(voice || round) {
      parts.push(label((options.mediaUnread ?? !!message.pFlags.media_unread) ? 'AccDescr.MediaNotPlayed' : 'AccDescr.MediaPlayed'));
      if(options.transcript && !mediaSpoiler && !options.sensitive) parts.push(label('AccDescr.VoiceTranscript', options.transcript));
    }
  }
  return parts;
}

export function accessibleMessageCounters(message: Message.message) {
  const parts: string[] = [];
  if(validCount(message.views)) parts.push(label('Views', message.views));
  if(validCount(message.replies?.replies)) {
    parts.push(label(message.replies.pFlags.comments ? 'Comments' : 'AccDescr.MessageReplies', message.replies.replies));
  }
  if(validCount(message.forwards) && message.forwards > 0) parts.push(label('SharesTooltip', message.forwards));
  if(message.post_author) parts.push(label('AccDescr.MessageAuthor', message.post_author));
  return parts;
}

export function accessibleScheduledDate(message: Message.message, date: string) {
  if(!message.pFlags.is_scheduled) return date;
  if(message.date === SEND_WHEN_ONLINE_TIMESTAMP) return label('MessageScheduledUntilOnline');
  if(message.pFlags.video_processing_pending) return label('AccDescr.ScheduledVideoProcessing');
  return date ? label('Chat.Date.ScheduledFor', date) : label('AccDescr.MessageScheduled');
}

/** Read only the currently expanded transcript; collapsed text remains hidden. */
export function visibleVoiceTranscript(bubble: HTMLElement) {
  const transcript = bubble.querySelector<HTMLElement>('.audio-transcribed-text:not(.hide):not(.is-error):not([aria-busy="true"])');
  if(!transcript || transcript.closest('[hidden], [inert], [aria-hidden="true"], .reply')) return '';
  return transcript.textContent?.trim() || '';
}

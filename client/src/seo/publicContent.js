import { createElement as h } from 'react';

export const typingIntro = {
  title: 'Lyrics Typing Game',
  tagline: 'Race to the beat.',
  description: 'Type song lyrics, see your speed and accuracy, and race friends online. Pick a track or search YouTube for a song you know by heart.',
};

const typingQuestions = [
  ['What is NitChat Type?', 'NitChat Type is a browser game where you type song lyrics line by line. Play a solo round or invite a friend to a private room.'],
  ['How do I type along with a song?', 'Pick a track or search YouTube by song and artist. If timed lyrics are available, switch to Synced to follow the playback. Choose Unsynced to type at your own pace.'],
  ['Can I practice with Bangla or Hindi songs?', 'Yes. When lyrics are available, turn on Banglish / Romanize to type Bangla or Hindi lyrics with a Latin-letter keyboard. The game shows the spelling it expects on screen.'],
  ['What if the game cannot find lyrics for my song?', 'Open Custom Track and paste the lyrics or practice text you want to type. You can also practice with any of the built-in tracks.'],
  ['How is a race scored?', 'Your results show words per minute (WPM), accuracy, and your longest combo. To track your progress, repeat the same song in the same mode and compare speed and accuracy together.'],
  ['Do I need to sign up to play?', 'No signup is required. NitChat Type starts a guest session in your browser when you open the game without signing in.'],
];

export function TypingHeroCopy() {
  return h('div', null,
    h('h1', { className: 'hero-title' }, typingIntro.title, h('br'),
      h('span', { className: 'gradient-text' }, typingIntro.tagline)),
    h('p', { className: 'hero-sub' }, typingIntro.description),
  );
}

export function TypingGuide() {
  return h('div', { className: 'type-guide' },
    h('section', { className: 'type-guide-panel', id: 'how-to-play', 'aria-labelledby': 'type-how-title' },
      h('h2', { id: 'type-how-title' }, 'How to play the lyrics typing game'),
      h('ol', null,
        h('li', null, 'Pick a built-in track or search for a song you know.'),
        h('li', null, 'Start a solo round at your own pace or share a private room code for a typing race with a friend.'),
        h('li', null, 'Type the highlighted lyrics and check your WPM and accuracy after the round.'),
      ),
      h('p', null, 'For your first round, keep lyrics unsynced and focus on accuracy. When you know the words and the track has timed lyrics, try the synced mode and follow the song.'),
    ),
    h('section', { className: 'type-guide-panel', 'aria-labelledby': 'type-faq-title' },
      h('h2', { id: 'type-faq-title' }, 'Lyrics typing FAQ'),
      ...typingQuestions.map(([question, answer]) => h('details', { key: question },
        h('summary', null, question), h('p', null, answer))),
    ),
  );
}

export const chatIntro = 'Start as a guest with an anonymous display name. Meet people who share your interests, chat in real time, or send a digital letter.';

export function TypingFeature({ preview, linkClassName = '' } = {}) {
  return h('section', {
    className: preview ? 'landing-type-feature' : undefined,
    id: preview ? 'lyrics-typing' : undefined,
    'aria-labelledby': 'lyrics-game-title',
  },
    h('div', { className: 'landing-type-copy' },
      h('h2', { className: 'faq-title', id: 'lyrics-game-title' }, 'Play the lyrics typing game'),
      h('p', { className: 'scene-desc' }, 'Pick a song and type along to its lyrics. Practice solo or race a friend in a private room.'),
      h('a', { className: linkClassName, href: '/type/' }, 'Play NitChat Type')),
    preview,
  );
}

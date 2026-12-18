import { createElement as h } from 'react';
import { ChevronUp, Github, Instagram, Linkedin, Mail } from 'lucide-react';

const socials = [
  { name: 'GitHub', href: 'https://github.com/dipkarmokar21', Icon: Github },
  { name: 'LinkedIn', href: 'https://www.linkedin.com/in/dipkarmokar/', Icon: Linkedin },
  { name: 'Instagram', href: 'https://www.instagram.com/shadow_hunter_knight', Icon: Instagram },
];

const columns = [
  {
    heading: 'Game',
    links: [
      ['Lobby', '/'],
      ['Choose Track', '/#race-tracks'],
      ['How to Play', '/#how-to-play'],
    ],
  },
  {
    heading: 'Stack',
    links: [
      ['PostgreSQL', '/#how-to-play'],
      ['Express + Socket.IO', '/#how-to-play'],
      ['React + Vite', '/#how-to-play'],
    ],
  },
];

// Used by both React pages and the public HTML build.
export default function SiteFooterContent({ contactAction } = {}) {
  const contact = contactAction
    || h('a', { href: 'mailto:support@nitchat.com' }, h(Mail, { size: 16 }), 'Contact');

  return h('footer', { className: 'nitchat-footer' },
    h('div', { className: 'nitchat-footer-inner' },
      h('div', { className: 'nitchat-footer-identity' },
        h('a', { className: 'nitchat-footer-brand', href: '/' },
          h('img', { className: 'nitchat-brand-icon', src: '/h.png', width: 35, height: 35, alt: '', loading: 'lazy' }),
          'NitChat'),
        h('p', null, 'Anonymous conversations, minus the noise.'),
        h('nav', { className: 'nitchat-footer-social', 'aria-label': 'Social media' },
          ...socials.map(({ name, href, Icon }) => h('a', {
            key: name, href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': name, title: name,
          }, h(Icon, { size: 18, 'aria-hidden': 'true' }))))),
      ...columns.map(({ heading, links }) =>
        h('nav', { key: heading, className: 'nitchat-footer-column', 'aria-label': heading },
          h('h2', { className: 'nitchat-footer-heading' }, heading),
          h('ul', { className: 'nitchat-footer-links' },
            ...links.map(([label, href]) => h('li', { key: label }, h('a', { href }, label))),
            heading === 'Support' ? h('li', { key: 'Contact' }, contact) : null))),
      h('div', { className: 'nitchat-footer-bottom' },
        h('small', null, `© ${new Date().getFullYear()} NitChat. All rights reserved.`),
        h('a', { className: 'nitchat-footer-top', href: '#' }, 'Back to top', h(ChevronUp, { size: 16, 'aria-hidden': 'true' })))),
  );
}

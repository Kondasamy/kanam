// Everything that makes this portfolio yours. Fork the repo, edit this file, run `pnpm photos`, and deploy.
export default {
  url: 'https://kanam.kondasamy.com',
  brand: 'KANAM',
  /** An optional second wordmark in another script, shown beside the brand. Set to null to hide it. */
  brandNative: { text: 'கணம்', lang: 'ta', meaning: 'a moment' } as {
    text: string;
    lang: string;
    meaning: string;
  } | null,
  tagline: 'A fraction of time. A lifetime of stories.',
  description:
    'KANAM is the photography of Kondasamy Jayaraman: streets after the rain, faces at work, and old stones that are still standing.',
  photographer: {
    name: 'Kondasamy Jayaraman',
    shortName: 'Samy',
    website: 'https://kondasamy.com',
  },
  email: 'hello@kondasamy.com',
  socials: [
    { label: 'GitHub', url: 'https://github.com/Kondasamy' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/kondasamy/' },
    { label: 'X', url: 'https://x.com/kondasamy' },
  ],
  /** The one accent colour, used for highlights, the active nav item and the index numbers. */
  accent: '#c8a36a',
  /** Where the source code lives, linked from the footer. Set to null to hide the link. */
  sourceUrl: 'https://github.com/Kondasamy/kanam' as string | null,
};

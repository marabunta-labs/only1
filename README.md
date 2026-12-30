# Only1

**Your pictures, your card game.** Any two cards share exactly one picture: find it first.

## Features

- 3 to 10 pictures per card (7 to 91 cards). Upload pictures or type emojis and words.
- Find the faces in your photos, also of groups, and cut them out in an oval or without the background, to make a deck of your family, class or guests.
- Customise shape, colours, border, back, picture cut, sizes and spacing; move, resize and turn pictures card by card.
- Print as PDF (A4 or Letter, with mirrored backs for double-sided printing) or export PNG.
- Play alone against the clock, or with up to 8 friends through an invite link.
- English, Español, Français, Deutsch and Português.

**Live: https://only1-seven.vercel.app**

No backend and no accounts. Pictures stay in the browser; in online matches they go to the other players over WebRTC ([PeerJS](https://peerjs.com) connects them).

![Only1](public/og-image.png)

## How it works

A deck is a finite projective plane: with `q + 1` pictures per card there are `q² + q + 1` cards and as many pictures, and every pair of cards meets in exactly one ([`src/lib/deck.ts`](src/lib/deck.ts)).

Faces are found and cut out in the browser with [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0), served from this same site: the models and their licence are in [`public/models`](public/models).

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

Pushes to `main` deploy to Vercel. Analytics (GA4 and PostHog) only load after the visitor accepts cookies.

## License

[MIT](LICENSE)

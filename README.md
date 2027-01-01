# Shoreburst

A fireworks simulator and show editor that runs in your browser.

### [▶ Play it now](https://drmedrasen.github.io/shoreburst/)

No install, no account. Works best on a computer with Chrome or Edge.

[![Preview: fireworks over a lake, a rubber duck made of sparks, and the show editor](docs/media/preview.webp)](https://drmedrasen.github.io/shoreburst/video/trailer.mp4)

**[Watch the full video with sound](https://drmedrasen.github.io/shoreburst/video/trailer.mp4)** (1:35)

## What you can do

- **Launch live:** every key fires a different rocket, `1` to `0`, `Q`, `W` and more. Turn on the red dot and every launch lands on the timeline.
- **Build your own rockets:** shapes, colors, trails and sounds, your own text, drawings and photos. Letters can burst one by one or rise as separate rockets.
- **Plan a show:** with music (beats are detected) or without. Drag rockets onto the timeline and choose where they rise.
- **Direct it:** spectator, drone, rooftop, rocket base, skyline or follow a rocket. Watch all cameras at once and cut with `1` to `6`.
- **Add a voice:** talk over the loudspeakers with your microphone. The local version can also speak typed comments, with the built-in voices on macOS or a voice service.
- **Save and export:** projects with autosave, a single file to pass on, and MP4 export rendered frame by frame.

The interface is available in English and German.

## Run it on your own computer

The local version adds YouTube links, AI help and generated voices. You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
git clone https://github.com/DrMedRasen/shoreburst.git
cd shoreburst
npm install
npm run dev
```

Then open http://127.0.0.1:5275/.

Developed and tested on macOS with Chrome. Other systems should work but have not been tested yet.

## Optional extras

These work only in the local version and are optional:

| Extra | What it adds |
| --- | --- |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) in `~/.local/bin` | Load music from a YouTube link. Only load tracks you are allowed to use. |
| [Claude Code](https://claude.com/claude-code) in `~/.local/bin` | Describe a rocket in words, AI choreography and AI camera cuts. Used only when you click the button for it. |
| ElevenLabs, Fish Audio, DeepSeek or any OpenAI-compatible service | Commentator voices and AI camera cuts. These services may cost money. |

API keys are entered in the app. They are stored in `~/.config/feuerwerk/schluessel.json` on your computer, outside this folder, and are only sent to the service they belong to.

The local server only listens on your own computer. Do not expose it to the internet.

## Website version

`npm run web` builds a version for any static web host into `dist-web`. It needs no server and stores projects in the visitor's browser. YouTube links, AI and generated voices are only part of the local version.

## Development

`npm test` runs all tests. The code comments and the notes in [docs](docs/ENTWICKLUNG.md) are in German.

## Credits

Sounds and the city photo were made by other people. See [CREDITS.md](CREDITS.md) for names and sources.

## License

Shoreburst is free for noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You may use, change and share it for personal projects, learning and other noncommercial purposes.

**Commercial use needs my permission.** Open an issue on GitHub and tell me what you have in mind.

The sounds and the city photo keep their own licenses, listed in [CREDITS.md](CREDITS.md).

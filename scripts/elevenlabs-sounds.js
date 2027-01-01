// Ersetzt die synthetischen Klangebenen durch ElevenLabs-Generierungen.
// Aufruf:  ELEVENLABS_API_KEY=... npm run sounds:elevenlabs   (optional: nur einzelne, z. B. „-- gross komodo")
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
const key = process.env.ELEVENLABS_API_KEY;
if (!key) { console.error('Bitte ELEVENLABS_API_KEY setzen (elevenlabs.io → Developers → API Keys).'); process.exit(1); }
const dir = new URL('../public/sounds/ai/', import.meta.url); mkdirSync(dir, { recursive: true });
const S = {
  donner: [4, 'Titanium salute firework, brutal sharp detonation overhead with deep chest-punching pressure wave, dry, single explosion, no echo, no crowd'],
  gross: [4, 'Large 12 inch firework shell burst, deep powerful natural boom, single explosion, dry, no echo, no crowd, no music'],
  mittel: [3, 'Medium 5 inch firework shell burst, punchy natural boom, single explosion, dry, no echo'],
  klein: [2, 'Small firework shell pop, short crisp report, single, dry, no echo'],
  launch: [2.6, 'Firework mortar launch, deep thump followed by a fast rising whoosh'],
  whistle: [2.2, 'Screaming whistling firework rocket ascending, rising pitch'],
  implode: [1.6, 'Reverse suction riser, energy imploding, ends abruptly at the peak'],
  komodo: [11, 'Apocalyptic gigantic explosion, blinding detonation, ground shaking shockwave, extremely deep sub bass, long thunder rolling through a city'],
};
const want = process.argv.slice(2);
for (const [name, [sec, text]] of Object.entries(S)) {
  if (want.length ? !want.includes(name) : existsSync(new URL(name + '.mp3', dir))) continue;
  const r = await fetch('https://api.elevenlabs.io/v1/sound-generation', { method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ text, duration_seconds: sec, prompt_influence: 0.55 }) });
  if (!r.ok) { console.error(name, r.status, (await r.text()).slice(0, 300)); process.exit(1); }
  writeFileSync(new URL(name + '.mp3', dir), Buffer.from(await r.arrayBuffer())); console.log('✓', name);
}
console.log('Fertig – Spiel neu laden, die KI-Klänge werden automatisch bevorzugt.');

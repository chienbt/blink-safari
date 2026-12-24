// Live signal: camera -> official SmartSpectra Electron SDK -> blink samples.
// The vendor class is passed in, so the same code runs in tests without a camera.
import { Emitter } from './emitter.js';
import { readPacket } from './packets.js';
import { PROBLEMS, SMALLER, hintFor, problemFromCamera, problemFromSdk } from './messages.js';

const RUNNING = 3;              // ProcessingStatus.kRunning
const FAILED = 5;               // ProcessingStatus.kError
const ALWAYS_FATAL = [2, 4];    // kAuthenticationFailed, kCreditExhausted
const STALLED = 8;              // kProcessingFailed, also sent when the start takes longer than 30 seconds
const TOO_SLOW = 14;            // kSustainedLowFrameRate
const WORTH_LESS = [3, STALLED, 13]; // kConfigurationFailed, kProcessingFailed, kMetricNotAuthorized: ask for less

// The key must not reach the screen, even if an error message ever quotes it.
const withoutKey = (text, key) => (key.trim().length < 4 ? String(text ?? '') : String(text ?? '').replaceAll(key, '(key)'));

export class LiveSource extends Emitter {
  #deps; #sdk = null; #stream = null; #run = 0; #trouble = ''; #smaller = false; #offer = null;

  constructor(deps) { super(); this.#deps = deps; }
  get kind() { return 'live'; }
  get trouble() { return this.#trouble; }   // the last thing the SDK complained about

  async start() {
    const { gate, getKey, openCamera, metrics } = this.#deps;
    gate.require();
    const run = ++this.#run;
    this.#smaller = false;
    const gone = () => run !== this.#run;

    const apiKey = await getKey();
    if (gone()) return;
    if (!apiKey) return this.#fail(PROBLEMS['no-key']);

    let stream;
    try { stream = await openCamera(); } catch (e) { return gone() ? undefined : this.#fail(problemFromCamera(e)); }
    if (gone()) { stream.getTracks().forEach((t) => t.stop()); return; }
    this.#stream = stream;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (!gone()) this.#fail(PROBLEMS['camera-lost']); });
    this.emit('stream', stream);

    await this.#measure(apiKey, [metrics.BLINKING, metrics.EXPRESSIONS], gone);
  }

  // Blinking is the game. Expressions only make the animals smile back, so a plan without
  // them must not stop the game. The refusal can come with the start or some time after it.
  async #measure(apiKey, requested, gone) {
    const { canShrink } = this.#deps;
    const end = (code, message) => {
      if (gone()) return;
      this.#trouble = problemFromSdk(code, withoutKey(message, apiKey)).detail;
      if (requested.length > 1 && WORTH_LESS.includes(code)) { this.#dropSdk(); return this.#measure(apiKey, requested.slice(0, 1), gone); }
      if (code === TOO_SLOW && canShrink(this.#stream)) return this.#offerSmaller(apiKey, requested, gone);
      this.#fail({ ...problemFromSdk(code), detail: this.#trouble });
    };
    try { await this.#startSdk(apiKey, requested, gone, end); } catch (e) { return end(e.code ?? 0, e.message); }
  }

  // The frame rate stayed too low. The SDK's guide says: do not restart automatically, offer a start that the
  // player asks for. So the session ends, the camera waits under the same consent, and nothing is measured.
  #offerSmaller(apiKey, requested, gone) {
    this.#dropSdk();
    this.#offer = { apiKey, requested, gone };
    this.emit('slow');
  }

  // The player pressed the button.
  async trySmaller() {
    const { gate, shrinkCamera } = this.#deps, offer = this.#offer;
    this.#offer = null;                                // a second press finds nothing
    if (!offer) return;                                 // none, or stopped since
    if (!gate.given) return this.stop();
    this.#smaller = true;
    this.emit('hint', SMALLER);
    const smaller = await shrinkCamera(this.#stream).catch(() => false);
    if (offer.gone()) return;                          // stopped or unplugged in the meantime
    if (!gate.given) return this.stop();
    if (!smaller) return this.#fail({ ...problemFromSdk(TOO_SLOW), detail: this.#trouble });
    return this.#measure(offer.apiKey, offer.requested, offer.gone);
  }

  async #startSdk(apiKey, requestedMetrics, gone, end) {
    const { SDK, decode } = this.#deps;
    const sdk = new SDK({ apiKey, requestedMetrics, enableTelemetry: false });
    this.#sdk = sdk;
    const live = () => sdk === this.#sdk && !gone();
    let starting = true, status = 0, trouble = null;
    // The SDK says "status: error" and sends the reason separately, in no promised order.
    // An error event alone can be harmless: one rejected frame, a short network problem.
    const giveUp = () => { if (live() && !starting) end(...(trouble ?? [0, 'stopped without a reason'])); };
    const serious = () => status === FAILED || ALWAYS_FATAL.includes(trouble[0]) || (trouble[0] === STALLED && status !== RUNNING);

    sdk.on('processingStatus', (s) => {
      if (!live()) return;
      status = s;
      if (s === RUNNING) { trouble = null; if (this.#smaller) this.emit('hint', hintFor(0)); this.emit('status', 'running'); }
      if (s === FAILED) setTimeout(giveUp, 300);
    });
    sdk.on('validationStatus', (code) => { if (live()) this.emit('hint', hintFor(code)); });
    sdk.on('error', (code, message) => {
      if (!live()) return;
      trouble = [code, message];
      this.#trouble = problemFromSdk(code, withoutKey(message, apiKey)).detail;
      if (serious()) giveUp();
    });
    sdk.on('metrics', (buffer) => {
      if (!live()) return;
      let packet;
      try { packet = readPacket(decode(buffer)); } catch { return; }   // one bad packet is not worth a stop
      if (packet.samples.length) this.emit('samples', packet.samples);
      if (packet.smile !== null) this.emit('smile', packet.smile);
    });
    sdk.useMediaStream(this.#stream);
    await sdk.start();
    starting = false;
    if (trouble && serious()) giveUp();
  }

  #dropSdk() {
    const sdk = this.#sdk;
    this.#sdk = null;
    try { sdk?.destroy(); } catch { /* already gone */ }
  }

  #release() {
    this.#stream?.getTracks().forEach((t) => t.stop());
    this.#stream = null;
    this.#offer = null;
  }

  #fail(problem) {
    this.#run++;
    this.#dropSdk();
    this.#release();
    this.emit('error', problem);
  }

  async stop() {
    this.#run++;
    this.#release();                       // our camera track first, the SDK's copy right after
    const sdk = this.#sdk;
    this.#sdk = null;
    if (!sdk) return;
    try { await sdk.stop(); } catch { /* it never got going */ }
    sdk.destroy();
  }

  cue() {}
}

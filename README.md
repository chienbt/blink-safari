# Blink Safari

A one-minute photo safari for the desktop. An animal pops up, you blink, and that was the shutter. The blink is measured live from a webcam by the [Presage SmartSpectra SDK](https://github.com/Presage-Security/SmartSpectra). At the end an owl turns the rules around: now you must *not* blink.

![The hippo has a lodger (picture made in replay mode)](docs/play.png)

This is a game. It is not a medical tool and says nothing about anybody's health.

## Play

You need Windows 11 (64 bit), Node.js 22.12 or newer, a webcam and an internet connection. No special graphics card: see "On an old or slow computer".

```bash
npm install --ignore-scripts
npm start
```

None of the packages needs its install script, so they can stay off. The first install downloads the SmartSpectra runtime for four platforms (about 350 MB). The first start downloads Electron.

**Two minutes, no key, no camera:** after the install, `npm run replay` plays a whole round by itself, and with `npm run keyboard` you take the photos.

```bash
npm run replay      # scripted blink timings play a whole round, marked REPLAY
npm run keyboard    # the space bar replaces your eyes, marked KEYBOARD
```

### The key

1. Register for a free key at <https://physiology.presagetech.com/auth/register>, then copy it from your portal page.
2. Put it in the environment variable `SMARTSPECTRA_API_KEY`. On Windows press Win + R, run `rundll32 sysdm.cpl,EditEnvironmentVariables`, and choose New under "User variables".
3. Open a new terminal and run `npm start`, or double-click `PLAY.cmd` (it also installs the packages the first time).

There is no login and no server of ours, so judges need nothing else.

### The camera

The game asks the webcam for 1280 x 720 at 30 frames a second, or for 320 x 240 when it uses the software driver below. An Android phone can be the webcam. In our live rounds it was connected by USB and passed on by scrcpy and the OBS virtual camera at 320 x 240. Windows 11 has a built-in way too, which we have not tried: Settings, Bluetooth & devices, Mobile devices, "Use as connected camera" ([Microsoft's guide](https://support.microsoft.com/en-us/windows/apps/phonelink/use-your-mobile-device-s-camera)). Sit facing the light, with one face in the picture.

### On an old or slow computer

Two things are taken care of:

- **No Vulkan.** SmartSpectra measures faces with Vulkan. If the PC has no working Vulkan driver, the game uses the software one that comes with Electron and writes one line about it in the terminal. The processor then does the work of the graphics card, so the game asks the camera for 320 x 240 from the start: in our test 1280 x 720 and 640 x 480 made the SDK stop with error 14, frame rate too low, and 320 x 240 ran. A driver you chose yourself with `VK_DRIVER_FILES` or `VK_ICD_FILENAMES` stays. Start the game as a normal user: Vulkan ignores this choice in programs run as administrator.
- **Too slow.** If SmartSpectra stops because the frame rate stayed too low (error 14), the round waits and a button offers "Try a smaller picture". Nothing restarts by itself, as the SDK's guide asks. The camera stays on under the same consent, but nothing is measured until you press. If 320 x 240 is too slow as well, the camera goes off and the game says why. Without a working graphics driver, close other heavy programs first: they need the same processor.

## Rules of the game

- Six animals visit, one at a time. Each does something silly for about two seconds.
- Blink during the silly bit for three suns, close to it for two, any other time for one.
- Blinked too early? Blink again. The better photo of each animal is kept.
- Blinked at nobody? You get a photo of a bush. It costs nothing.
- Smile while you take a photo and some of the animals smile back. No points, just manners.
- Then the owl comes. Seven seconds, eyes open. If you blink, the owl wins and lets you know.

### Without hands

One press is needed for camera consent, because a camera must not turn on by itself. It can be a click, Enter, or a switch that acts as Enter. After that the eyes do everything: closing them for about a second starts a round and starts the next one. A chime says when to open them again, so leave the sound on. This gesture is tested with synthetic input, not yet with a real face. The round itself has been played with the eyes alone.

## How the SmartSpectra SDK is used

```
webcam ─ getUserMedia ─ SmartSpectraSDK (renderer) ─ official preload bridge ─ SDK runtime (main process)
                                                                                      │
   game ◄─ BlinkTracker ◄─ readPacket ◄─ decodeMetrics ◄──────── metrics event ◄──────┘
```

| What | Where |
| --- | --- |
| Official Electron integration of `@smartspectra/node-sdk` 3.5.0 | `src/main/main.js`, `src/main/preload.cjs` |
| Requests exactly two metrics, `BLINKING` and `EXPRESSIONS`, with `enableTelemetry: false` | `src/signal/live-source.js` |
| Reads `face.blinking[].detected` and the top `face.expression[].scores` | `src/signal/packets.js` |
| Turns "eyes closed" samples into *blink*, *hold* and *open* | `src/signal/blink-tracker.js` |
| One adapter, three sources: live, replay, keyboard | `src/signal/adapter.js` |
| Looks for a Vulkan driver before the SDK starts | `src/main/vulkan.js`, `src/main/vulkan-probe.cjs` |

Three details that matter in play:

- **The photo shows the moment of the blink.** A measurement arrives slightly after the eyes closed. The SDK puts the camera time on every sample, and the scene is drawn from the time alone, so the game goes back and draws the photo for that instant. The number of milliseconds on screen is that difference. In the first live round we saw 0 to 15 ms. In the recording of the second, half of the readings were below about 60 ms, nine out of ten below 100 ms, and the highest we found was 167 ms. It is an estimate: the SDK sets its clock at the first picture, and the camera's own delay is not in it.
- **A lost face pauses the round.** The SDK's `validationStatus` tells the game when there is no face or more than one. If the measurements just stop, the round waits after 0.9 seconds and the line says "no signal", so nobody beats the owl by leaving. Once the duel is decided, the album comes even if you walk away. In the recording of our second live round a new reading came at least every 0.2 seconds.
- **The label comes from the source.** The badge at the top says LIVE, REPLAY or KEYBOARD, together with a running line of the signal. Replay cannot say LIVE.

If `EXPRESSIONS` is refused or its model does not load, the game starts again with `BLINKING` only. Then nobody smiles back, and everything else works. If the SDK is not ready after a minute, the camera goes off and the game says so.

## Consent and Data Handling

- **Consent.** The first screen says what is measured, what stays, what goes out and for how long. The camera is blocked until "Turn on the camera" is pressed. Consent ends when the camera stops, for whatever reason, and is not remembered: every start asks again.
- **What is measured.** Eyes open or closed, and facial expression. The SDK scores eight expressions; the game only looks if "happy" is the highest. No pulse, no breathing, nothing else is requested.
- **Storage.** The game writes no pictures, no video, no measurements and no scores to disk. The album is made of drawings and is gone when you leave it. The SDK writes files of its own: a technical log in the Windows Temp folder (`SmartSpectra.*.log.*`, its name contains the computer and user name) and a device key under `%LOCALAPPDATA%\Presage`. In the logs of our refused starts we saw status messages, no pictures, no measured values and not the key. Electron keeps its usual browser cache and settings under `%APPDATA%\Blink Safari`.
- **Sharing and network.** The game itself sends nothing; its page is not allowed to open network connections. The SmartSpectra SDK goes online to check the key, to register the device, to load measuring models and to count scanning time for billing: its log shows a usage check at the start, and we found no setting that turns that off. There is no offline mode. Presage's documentation speaks of an on-device pipeline and says its telemetry carries no pictures and no measured values. We did not inspect the traffic. [Presage's privacy policy](https://api.physiology.presagetech.com/privacypolicy) applies to the SDK. It is written for all of Presage's products and is wider than what this game asks for: it also names video and biometric information, and research to improve the SDK.
- **SDK telemetry.** On by default in the SDK, switched off here with `enableTelemetry: false`.
- **Retention and deletion.** Camera pictures and samples live in memory only. "Stop the camera", Escape or closing the window ends the camera at once. The three folders above can be cleaned by hand. After a minute without a blink or a key press the camera turns itself off. For anything Presage holds, its policy gives no fixed period and names support@presagetech.com for deletion.
- **AI services.** None are used by the game.
- **The key.** Read from the environment variable, given to the SDK after consent. The game never writes it to a file, a log or the screen.
- **Children.** Under 13: ask a parent first. The first screen says so.

## Tests

```bash
npm test            # 102 tests of the rules, the signal, consent and the Vulkan check
npm run test:app    # opens the real window and plays, about five minutes
```

What has been checked, on Windows 11 with Node.js 22.24 and Electron 45.8.2:

| Claim | State |
| --- | --- |
| Scoring, forgiven blinks, late packets, owl, consent gate, missing key | tested (`npm test`) |
| A whole replay round, keyboard play, the missing-key screen, 1280 and 1920 wide | tested (`npm run test:app`) |
| Camera pictures reach the SDK bridge at 1280 x 720; hands-free start; pause when the face is lost; camera off after a minute, after an error and after Stop | tested with Chromium's test picture and a stand-in for the SDK's measuring core |
| The real SDK runtime loads, reaches Presage's server and is refused with a blank or wrong key (HTTP 401); the game explains it | tested |
| A PC without Vulkan: the check finds none with the SDK's own Vulkan loader, and finds the software driver after the fallback | tested on a real PC without Vulkan |
| Error 14: the button, a double press, Stop before and after the press; the small picture from the start with the software driver | tested with Chromium's test picture and the stand-in |
| The real SDK with the software driver chosen by the game itself | with a quiet PC live for the full 60 seconds in 3 of 3 runs; with other heavy programs running, 2 of 4 runs stopped with error 14. A test picture was the camera, with no face in it |
| Blinks of a real person measured with a valid key | tested in two whole rounds on 24 December 2026, by one player with glasses: 19 and 18 of 21 suns, 6 of 6 animals each time, the owl won after 0.5 and 3.3 seconds. Two blinks in the warm-up were counted as two. The software driver was set by hand for these rounds |
| A lost face signal pauses a live round | seen once with a real face, then the round went on. After these rounds the limit without a measurement was cut from 6 to 0.9 seconds; the new limit and the "no signal" line are tested with the stand-in only |
| The camera turns itself off after a minute without a blink | seen live, with the camera pointing at a ceiling |
| Smiles, and starting with closed eyes | tested with synthetic input only |
| Graphics cards | the live rounds ran on one PC, with an NVIDIA GT 530 that has no Vulkan. Live play on a PC with a Vulkan driver is not tested |
| macOS and Linux | not tested |

## Credits

Code: MIT, see `LICENSE`. All drawings and sounds are made in code for this project. The SmartSpectra SDK is proprietary software of Presage and is installed from npm under [its own terms](https://physiology.presagetech.com/tos). Fonts: Londrina Solid and Atkinson Hyperlegible (SIL Open Font License), installed from npm through Fontsource. Built with Electron and esbuild. The software Vulkan driver is SwiftShader (Apache License 2.0), part of Electron. This project was made with AI assistance.

# Penguin Sampler

A pad sampler app built with React Native (Expo) targeting iOS and Web.

## Features

- **16-pad grid** with 4 banks (A–D) = 64 sample slots
- **Low-latency audio** via `react-native-audio-api` (Web Audio API on both platforms)
- **Mic recording** — record directly to a pad
- **File import** — load WAV, MP3, M4A from device
- **Per-pad controls** — volume, pitch (-12 to +12 semitones), loop, reverse, gate (hold to play)
- **Master FX** — delay and reverb on the mix bus with per-effect enable, mix, and tone controls
- **Haptic feedback** on iOS pad triggers
- **Persistent storage** — pad assignments survive app restarts

Run tests with `npm test`.

## Getting Started

```bash
# Install dependencies
npm install

# iOS simulator (requires development build — no Expo Go)
npx expo run:ios

# Physical iPhone / iPad (USB, Developer Mode enabled on device)
npm run ios:device

# Web
npx expo start --web
```

> **Note:** `react-native-audio-api` contains native code and requires an Expo development build. It will not work in Expo Go.

### iPad (native dev build)

1. Plug in the iPad (or pair it wirelessly in Xcode), enable **Developer Mode** on the device, and keep the iPad on the **same Wi‑Fi** as your Mac.
2. Install the dev build once: `npm run ios:device` and select your iPad when prompted.
3. Start Metro for daily work: `npm run start:lan` (same network) or `npm run start:tunnel` (guest Wi‑Fi / firewall issues).
4. Open **Penguin Sampler** on the iPad. Scan the terminal QR code or enter `exp://YOUR_MAC_IP:8081` in the dev client.
5. If the server is not discovered, allow **Local Network** for Penguin Sampler in iPad Settings → Privacy & Security → Local Network.

If the bundler only advertises `localhost`, set your Mac’s LAN IP explicitly:

```bash
REACT_NATIVE_PACKAGER_HOSTNAME=192.168.x.x npm run start:lan
```

## Project Structure

```
app/              Expo Router screens
  _layout.tsx     Root layout + provider
  index.tsx       Main sampler screen

src/
  audio/          Audio engine layer
    AudioEngine   Singleton AudioContext, pad trigger/stop
    SampleBank    File storage, metadata persistence
    Recorder      Microphone recording wrapper
  components/     UI components
    PadGrid       4x4 responsive pad grid
    Pad           Individual pad with animations
    BankSelector  Bank switcher (A–D)
    RecordButton  Recording flow UI
    ImportButton  File picker
    VolumeSlider  Step-based volume control
  store/          State management
    SamplerContext  React Context + useReducer
  constants/      Theme colors, audio defaults
  utils/          File path helpers
```

## Tech Stack

- **Expo SDK 56** with TypeScript
- **react-native-audio-api** — high-performance Web Audio API for React Native
- **expo-file-system** — sample file storage
- **expo-document-picker** — audio file import
- **expo-haptics** — tactile feedback
- **AsyncStorage** — pad/bank metadata persistence

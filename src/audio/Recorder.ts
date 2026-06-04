import { Platform } from 'react-native';

let AudioRecorder: any;
let AudioManager: any;
let FileFormat: any;
let FilePreset: any;
let FileDirectory: any;

if (Platform.OS !== 'web') {
  const audioApi = require('react-native-audio-api');
  AudioRecorder = audioApi.AudioRecorder;
  AudioManager = audioApi.AudioManager;
  FileFormat = audioApi.FileFormat;
  FilePreset = audioApi.FilePreset;
  FileDirectory = audioApi.FileDirectory;
}

interface RecordingResult {
  status: 'success' | 'error';
  filePath?: string;
  duration?: number;
  message?: string;
}

let recorder: any = null;
let mediaRecorder: MediaRecorder | null = null;
let mediaChunks: Blob[] = [];

// Web-only: cached audio stream to avoid repeated getUserMedia calls
let cachedStream: MediaStream | null = null;
let isPrewarmingAttempted = false;

function getRecorder() {
  if (Platform.OS === 'web') return null;

  if (!recorder) {
    AudioManager.setAudioSessionOptions({
      iosCategory: 'playAndRecord',
      iosMode: 'default',
      iosOptions: ['defaultToSpeaker'],
    });

    recorder = new AudioRecorder();
    recorder.enableFileOutput({
      format: FileFormat.Wav,
      preset: FilePreset.High,
      directory: FileDirectory.Document,
      subDirectory: 'samples',
      fileNamePrefix: 'rec',
    });
  }
  return recorder;
}

export async function prewarmRecorder(): Promise<void> {
  if (isPrewarmingAttempted) return;
  isPrewarmingAttempted = true;

  if (Platform.OS === 'web') {
    try {
      cachedStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      // Permission denied or unavailable; recording will fall back to normal flow
    }
  } else {
    try {
      // Initialize native recorder and audio session
      getRecorder();
      // Pre-warm the audio session
      await AudioManager.setAudioSessionActivity(false);
    } catch {
      // Initialization failed; recording will still work but may be slower
    }
  }
}

export async function requestPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      // If we have a cached stream from pre-warming, it means permissions were granted
      if (cachedStream && cachedStream.active) {
        return true;
      }
      // Otherwise, request permissions (falls back to normal flow if pre-warming wasn't run)
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      cachedStream = stream;
      return true;
    } catch {
      return false;
    }
  }

  const result = await AudioManager.requestRecordingPermissions();
  return result === 'Granted';
}

export async function startRecording(): Promise<boolean> {
  const hasPermission = await requestPermissions();
  if (!hasPermission) return false;

  if (Platform.OS === 'web') {
    try {
      // Reuse cached stream if available, otherwise acquire a new one
      const stream = cachedStream && cachedStream.active ? cachedStream : await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) mediaChunks.push(e.data);
      };
      mediaRecorder.start();
      return true;
    } catch {
      return false;
    }
  }

  const rec = getRecorder();
  await AudioManager.setAudioSessionActivity(true);
  const result = rec.start();
  return result.status !== 'error';
}

export async function stopRecording(): Promise<RecordingResult> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (!mediaRecorder) {
        resolve({ status: 'error', message: 'No active recording' });
        return;
      }
      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder?.mimeType || 'audio/webm';
        const blob = new Blob(mediaChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        mediaRecorder?.stream.getTracks().forEach(t => t.stop());
        mediaRecorder = null;
        mediaChunks = [];
        resolve({ status: 'success', filePath: url, duration: 0 });
      };
      mediaRecorder.stop();
    });
  }

  const rec = getRecorder();
  const result = rec.stop();
  AudioManager.setAudioSessionActivity(false);

  if (result.status === 'error') {
    return { status: 'error', message: result.message };
  }

  return {
    status: 'success',
    filePath: result.paths?.[0],
    duration: result.duration,
  };
}

export function isCurrentlyRecording(): boolean {
  if (Platform.OS === 'web') {
    return mediaRecorder?.state === 'recording';
  }
  const rec = getRecorder();
  return rec?.isRecording() ?? false;
}

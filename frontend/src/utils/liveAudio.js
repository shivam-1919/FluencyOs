import { getApiBaseUrl } from "../api/client";

export function getWebSocketBaseUrl() {
  const apiBase = getApiBaseUrl();
  if (apiBase.startsWith("https://")) {
    return apiBase.replace("https://", "wss://");
  }
  if (apiBase.startsWith("http://")) {
    return apiBase.replace("http://", "ws://");
  }
  return apiBase;
}

export function downsampleTo16kPcmBase64(float32Input, inputSampleRate) {
  const targetRate = 16000;
  let samples = float32Input;
  if (inputSampleRate !== targetRate) {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.max(1, Math.round(float32Input.length / ratio));
    samples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(float32Input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j += 1) {
        sum += float32Input[j];
        count += 1;
      }
      samples[i] = count > 0 ? sum / count : float32Input[start] || 0;
    }
  }

  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export class LiveAudioPlayer {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.nextTime = 0;
    this.activeSources = new Set();
    this.freqBuffer = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      try {
        this.ctx = new AudioCtx({ sampleRate: 24000 });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.connect(this.ctx.destination);
      this.freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
      this.nextTime = this.ctx.currentTime;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  playPcm24kBase64(base64Data) {
    this.ensureContext();
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i += 1) {
      float32[i] = int16[i] / 32768;
    }

    const buffer = this.ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);

    const now = this.ctx.currentTime;
    if (this.nextTime < now) {
      this.nextTime = now + 0.02;
    }
    source.start(this.nextTime);
    this.nextTime += buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  interrupt() {
    this.activeSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    this.activeSources.clear();
    if (this.ctx) {
      this.nextTime = this.ctx.currentTime;
    }
  }

  getVolumeLevel() {
    if (!this.analyser || !this.freqBuffer || this.activeSources.size === 0) {
      return 0;
    }
    this.analyser.getByteFrequencyData(this.freqBuffer);
    let total = 0;
    for (let i = 0; i < this.freqBuffer.length; i += 1) {
      total += this.freqBuffer[i];
    }
    return Math.min(1, total / (this.freqBuffer.length * 140));
  }

  isSpeaking() {
    return this.activeSources.size > 0;
  }

  close() {
    this.interrupt();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.analyser = null;
    }
  }
}

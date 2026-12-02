import { getApiBaseUrl } from "../api/client.js";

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

const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(2048);
    this._offset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    for (let i = 0; i < ch.length; i++) {
      this._buf[this._offset++] = ch[i];
      if (this._offset >= this._buf.length) {
        this.port.postMessage(this._buf.slice(0));
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('fluencyos-pcm-capture', PcmCaptureProcessor);
`;

export async function createMicPcmStreamer(micCtx, mediaStream, { onPcm16Base64, onRmsLevel }) {
  const source = micCtx.createMediaStreamSource(mediaStream);
  const silentGain = micCtx.createGain();
  silentGain.gain.value = 0;
  silentGain.connect(micCtx.destination);

  let lastUiTs = 0;
  const handleSamples = (float32) => {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (onRmsLevel && now - lastUiTs > 90) {
      lastUiTs = now;
      let sumSq = 0;
      for (let i = 0; i < float32.length; i += 8) {
        sumSq += float32[i] * float32[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, float32.length / 8));
      onRmsLevel(Math.min(1, rms * 6.5));
    }
    if (onPcm16Base64) {
      onPcm16Base64(downsampleTo16kPcmBase64(float32, micCtx.sampleRate));
    }
  };

  if (micCtx.audioWorklet && typeof AudioWorkletNode !== "undefined" && typeof Blob !== "undefined") {
    let blobUrl = "";
    try {
      blobUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: "application/javascript" }));
      await micCtx.audioWorklet.addModule(blobUrl);
      const workletNode = new AudioWorkletNode(micCtx, "fluencyos-pcm-capture");
      workletNode.port.onmessage = (ev) => handleSamples(ev.data);
      source.connect(workletNode);
      workletNode.connect(silentGain);
      URL.revokeObjectURL(blobUrl);
      return {
        mode: "worklet",
        dispose: () => {
          try {
            workletNode.port.onmessage = null;
            source.disconnect();
            workletNode.disconnect();
            silentGain.disconnect();
          } catch {
            // ignore cleanup errors
          }
        },
      };
    } catch {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
  }

  const processor = micCtx.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (ev) => handleSamples(ev.inputBuffer.getChannelData(0));
  source.connect(processor);
  processor.connect(silentGain);
  return {
    mode: "script-processor",
    dispose: () => {
      try {
        processor.onaudioprocess = null;
        source.disconnect();
        processor.disconnect();
        silentGain.disconnect();
      } catch {
        // ignore cleanup errors
      }
    },
  };
}

export class LiveAudioPlayer {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.nextTime = 0;
    this.activeSources = new Set();
    this.freqBuffer = null;
    this.generation = 0;
    this.blockedGen = -1;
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

  playPcm24kBase64(base64Data, turnGen = null) {
    if (turnGen !== null && turnGen <= this.blockedGen) {
      return;
    }
    this.ensureContext();
    const binary = atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }

    const int16 = new Int16Array(bytes.buffer);
    if (int16.length === 0) return;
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
    if (this.nextTime < now || this.nextTime - now > 2.5) {
      this.nextTime = now + 0.02;
    }
    source.start(this.nextTime);
    this.nextTime += buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  interrupt(turnGen = null) {
    this.generation += 1;
    if (turnGen !== null) {
      this.blockedGen = Math.max(this.blockedGen, turnGen);
    }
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

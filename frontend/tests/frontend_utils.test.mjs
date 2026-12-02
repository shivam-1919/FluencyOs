import assert from "node:assert/strict";
import test from "node:test";

// Provide minimal browser globals before importing client/liveAudio in Node ESM.
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

const { getApiBaseUrl } = await import("../src/api/client.js");
const { downsampleTo16kPcmBase64, getWebSocketBaseUrl, LiveAudioPlayer } = await import(
  "../src/utils/liveAudio.js"
);
const { FaceEyeContactTracker } = await import("../src/utils/faceTracker.js");

test("getApiBaseUrl and getWebSocketBaseUrl normalize dev and single-origin hosts", () => {
  globalThis.window = {
    location: {
      origin: "http://localhost:5173",
      hostname: "localhost",
      port: "5173",
    },
  };
  assert.equal(getApiBaseUrl(), "http://127.0.0.1:8000/api/v1");
  assert.equal(getWebSocketBaseUrl(), "ws://127.0.0.1:8000/api/v1");

  globalThis.window = {
    location: {
      origin: "https://fluencyos.example.com",
      hostname: "fluencyos.example.com",
      port: "",
    },
  };
  assert.equal(getApiBaseUrl(), "https://fluencyos.example.com/api/v1");
  assert.equal(getWebSocketBaseUrl(), "wss://fluencyos.example.com/api/v1");
});

test("downsampleTo16kPcmBase64 produces valid clamped 16kHz Int16 PCM base64", () => {
  // 4800 samples at 48 kHz = 0.1s -> 1600 samples at 16 kHz = 3200 bytes
  const input = new Float32Array(4800);
  for (let i = 0; i < input.length; i += 1) {
    input[i] = i % 2 === 0 ? 1.5 : -1.5; // test clipping clamps cleanly
  }
  const b64 = downsampleTo16kPcmBase64(input, 48000);
  const raw = Buffer.from(b64, "base64");
  assert.equal(raw.byteLength, 3200);

  const pcm = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  assert.equal(pcm.length, 1600);
  for (let i = 0; i < pcm.length; i += 1) {
    assert.ok(pcm[i] >= -32768 && pcm[i] <= 32767);
  }
});

test("LiveAudioPlayer blocks stale turnGen chunks after interrupt", () => {
  const player = new LiveAudioPlayer();
  player.interrupt(3);
  assert.equal(player.blockedGen, 3);
  assert.equal(player.generation, 1);

  // Calling play with turnGen <= blockedGen exits before creating AudioContext in Node
  player.playPcm24kBase64("AAAA", 3);
  assert.equal(player.ctx, null);
  assert.equal(player.isSpeaking(), false);
});

test("FaceEyeContactTracker reports default summary and resets safely on close", () => {
  const tracker = new FaceEyeContactTracker();
  assert.equal(tracker.adaptiveIntervalMs, 125);
  assert.deepEqual(tracker.getSummary(), {
    frames_analyzed: 0,
    eye_contact_pct: 0,
    face_present_pct: 0,
    head_stability_pct: 100,
  });

  tracker.noseHistory.push([0.5, 0.5]);
  tracker.stabilitySamples.push(92);
  tracker.lastTimestampMs = 1234;
  tracker.status = "active";
  tracker.close();

  assert.equal(tracker.status, "idle");
  assert.equal(tracker.lastTimestampMs, 0);
  assert.equal(tracker.noseHistory.length, 0);
  assert.equal(tracker.stabilitySamples.length, 0);
});

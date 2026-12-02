import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

const WASM_BASE =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export class FaceEyeContactTracker {
  constructor() {
    this.landmarker = null;
    this.status = "idle"; // idle | loading | active | unavailable
    this.totalFrames = 0;
    this.faceFrames = 0;
    this.eyeContactFrames = 0;
    this.noseHistory = [];
    this.stabilitySamples = [];
    this.lastTimestampMs = 0;
    this.lastAnalyzedAt = 0;
    this.adaptiveIntervalMs = 125; // ~8 FPS target, backs off on slower devices
  }

  async init() {
    if (this.landmarker) return true;
    this.status = "loading";
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      } catch {
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      }
      this.status = "active";
      return true;
    } catch {
      this.status = "unavailable";
      return false;
    }
  }

  analyzeFrame(videoElement, timestampMs) {
    if (
      !this.landmarker ||
      !videoElement ||
      videoElement.readyState < 2 ||
      videoElement.videoWidth === 0 ||
      (typeof document !== "undefined" && document.hidden)
    ) {
      return null;
    }

    if (this.lastAnalyzedAt && timestampMs - this.lastAnalyzedAt < this.adaptiveIntervalMs) {
      return null;
    }
    this.lastAnalyzedAt = timestampMs;

    const monotonicTs = Math.max(this.lastTimestampMs + 1, Math.floor(timestampMs));
    this.lastTimestampMs = monotonicTs;

    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    let result;
    try {
      result = this.landmarker.detectForVideo(videoElement, monotonicTs);
    } catch {
      return null;
    }
    const elapsedMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    this.adaptiveIntervalMs = elapsedMs > 85 ? 250 : 125;

    this.totalFrames += 1;
    const landmarks = result?.faceLandmarks?.[0];
    if (!landmarks || landmarks.length < 460) {
      return {
        facePresent: false,
        lookingAtCamera: false,
        eyeContactPct: this.getEyeContactPct(),
        facePresentPct: this.getFacePresentPct(),
        headStabilityPct: this.getHeadStabilityPct(),
        gazeHint: "Face not visible in frame",
      };
    }

    this.faceFrames += 1;

    // 1. Head orientation via facial landmark symmetry
    const nose = landmarks[1];
    const leftCheek = landmarks[234];
    const rightCheek = landmarks[454];
    const forehead = landmarks[10];
    const chin = landmarks[152];

    const horizSpan = Math.max(0.001, Math.abs(rightCheek.x - leftCheek.x));
    const horizSym = (nose.x - Math.min(leftCheek.x, rightCheek.x)) / horizSpan;
    const vertSpan = Math.max(0.001, Math.abs(chin.y - forehead.y));
    const vertRatio = (nose.y - forehead.y) / vertSpan;

    const headFacing =
      horizSym >= 0.34 &&
      horizSym <= 0.66 &&
      vertRatio >= 0.34 &&
      vertRatio <= 0.72;

    // 2. Eye gaze blendshapes (looking away vs looking at screen/camera)
    const categories = result?.faceBlendshapes?.[0]?.categories || [];
    const bs = {};
    for (const c of categories) {
      bs[c.categoryName] = c.score;
    }
    const maxLookAway = Math.max(
      bs.eyeLookOutLeft || 0,
      bs.eyeLookOutRight || 0,
      bs.eyeLookInLeft || 0,
      bs.eyeLookInRight || 0,
      bs.eyeLookUpLeft || 0,
      bs.eyeLookUpRight || 0,
      bs.eyeLookDownLeft || 0,
      bs.eyeLookDownRight || 0
    );

    const lookingAtCamera = headFacing && maxLookAway < 0.45;
    if (lookingAtCamera) {
      this.eyeContactFrames += 1;
    }

    // 3. Rolling head stability from nose tip motion
    this.noseHistory.push({ x: nose.x, y: nose.y });
    if (this.noseHistory.length > 12) {
      this.noseHistory.shift();
    }
    if (this.noseHistory.length >= 4) {
      let motion = 0;
      for (let i = 1; i < this.noseHistory.length; i += 1) {
        const dx = this.noseHistory[i].x - this.noseHistory[i - 1].x;
        const dy = this.noseHistory[i].y - this.noseHistory[i - 1].y;
        motion += Math.hypot(dx, dy);
      }
      const avgMotion = motion / (this.noseHistory.length - 1);
      const frameStability = Math.max(30, Math.min(100, Math.round(100 - avgMotion * 1600)));
      this.stabilitySamples.push(frameStability);
      if (this.stabilitySamples.length > 150) {
        this.stabilitySamples.shift();
      }
    }

    let gazeHint = "Strong eye contact (est.)";
    if (horizSpan < 0.12 || vertSpan < 0.14) {
      gazeHint = "Move slightly closer or improve lighting";
    } else if (!headFacing) {
      gazeHint = "Keep your head centered toward the camera";
    } else if (!lookingAtCamera) {
      gazeHint = "Eyes drifting away — look toward the camera lens";
    }

    return {
      facePresent: true,
      lookingAtCamera,
      eyeContactPct: this.getEyeContactPct(),
      facePresentPct: this.getFacePresentPct(),
      headStabilityPct: this.getHeadStabilityPct(),
      gazeHint,
    };
  }

  getEyeContactPct() {
    if (this.totalFrames === 0) return 0;
    return Math.round((this.eyeContactFrames / this.totalFrames) * 100);
  }

  getFacePresentPct() {
    if (this.totalFrames === 0) return 0;
    return Math.round((this.faceFrames / this.totalFrames) * 100);
  }

  getHeadStabilityPct() {
    if (this.stabilitySamples.length === 0) return 100;
    const sum = this.stabilitySamples.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.stabilitySamples.length);
  }

  getSummary() {
    return {
      frames_analyzed: this.totalFrames,
      eye_contact_pct: this.getEyeContactPct(),
      face_present_pct: this.getFacePresentPct(),
      head_stability_pct: this.getHeadStabilityPct(),
    };
  }

  close() {
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // ignore
      }
      this.landmarker = null;
    }
    this.noseHistory = [];
    this.stabilitySamples = [];
    this.lastTimestampMs = 0;
    this.lastAnalyzedAt = 0;
    this.status = "idle";
  }
}

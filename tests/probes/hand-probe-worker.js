import { FilesetResolver, HandLandmarker } from '/public/vendor/mediapipe/vision_bundle.mjs';
let lm = null;
onmessage = async ({ data }) => {
  try {
    if (data.init) {
      const fileset = await FilesetResolver.forVisionTasks('/public/vendor/mediapipe/wasm', true);
      lm = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/public/vendor/models/hand_landmarker.task', delegate: data.delegate },
        runningMode: 'VIDEO', numHands: 2,
      });
      postMessage({ ready: true });
      return;
    }
    const t = performance.now();
    const r = lm.detectForVideo(data.bitmap, data.ts);
    data.bitmap.close();
    postMessage({ ms: performance.now() - t, landmarks: r.landmarks, handedness: r.handedness.map((h) => h[0]?.categoryName) });
  } catch (e) { postMessage({ error: String(e?.message ?? e).slice(0, 300) }); }
};

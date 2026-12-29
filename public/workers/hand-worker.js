// Hand tracking off the main thread. Messages in: {type:'init'}, {type:'frame', bitmap, aspect, session}.
// Every frame gets one answer: 'hands', or 'missed' when it could not be read.
import { stayLocal } from './stay-local.js';

// The library reports usage figures to Google. It is imported in init(), after this line, so it never can.
stayLocal(self);

let tracker = null;
let lastStamp = 0;

// VIDEO mode rejects a timestamp that does not increase.
function read(image) {
  lastStamp = Math.max(performance.now(), lastStamp + 1);
  return tracker.detectForVideo(image, lastStamp).landmarks;
}

async function load(HandLandmarker, fileset, delegate) {
  const canvas = new OffscreenCanvas(1, 1);
  tracker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: '/vendor/models/hand_landmarker.task', delegate },
    canvas,
    runningMode: 'VIDEO',
    numHands: 2,
  });
  // The first read can take over a second, so it happens here and not in a fight.
  const blank = new OffscreenCanvas(320, 240);
  // A canvas with no context cannot be turned into a bitmap.
  blank.getContext('2d');
  const bitmap = blank.transferToImageBitmap();
  read(bitmap);
  bitmap.close();
  // The library does not watch for lost graphics, and could go on answering without ever finding a hand.
  // Lost while loading is a failed try, so the CPU gets its turn. Lost later is for the page to show.
  if (canvas.getContext('webgl2')?.isContextLost()) throw new Error('the graphics stopped');
  canvas.addEventListener('webglcontextlost', () => postMessage({ type: 'error', message: 'the graphics stopped' }));
}

async function init() {
  const { FilesetResolver, HandLandmarker } = await import('/vendor/mediapipe/vision_bundle.mjs');
  const fileset = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm', true);
  try {
    await load(HandLandmarker, fileset, 'GPU');
  } catch (error) {
    console.warn('GPU hand tracking failed, using the CPU', error);
    try {
      tracker?.close();
    } catch {
      // The CPU try needs nothing from the first one.
    }
    // Let go of as well, or its memory stays in use while the second one loads.
    tracker = null;
    // The library uses its loader up on the first try, and importing the script again does not run it again.
    self.ModuleFactory = (await import('/vendor/mediapipe/wasm/vision_wasm_module_internal.js')).default;
    await load(HandLandmarker, fileset, 'CPU');
  }
}

onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      await init();
      postMessage({ type: 'ready' });
    } catch (error) {
      postMessage({ type: 'error', message: String(error?.message ?? error) });
    }
    return;
  }
  const { bitmap, aspect, session } = data;
  try {
    postMessage({ type: 'hands', hands: read(bitmap), aspect, session });
  } catch (error) {
    console.warn('hand read failed', error);
    postMessage({ type: 'missed' });
  } finally {
    bitmap.close();
  }
};

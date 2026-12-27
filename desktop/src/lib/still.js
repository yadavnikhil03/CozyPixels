// Small stills made in the webview, for videos and for pictures the backend can't read.

const WIDTH = 480;
const HEIGHT = 300;
const LOAD_TIMEOUT = 10_000;

/** Runs a few jobs at a time. `cancel` drops the job if it has not started yet. */
function makeQueue(atOnce) {
  const waiting = [];
  let running = 0;

  const next = () => {
    while (running < atOnce && waiting.length) {
      running += 1;
      // Newest first: those are the cards on screen now.
      const { work, resolve, reject } = waiting.pop();
      work().then(resolve, reject).finally(() => {
        running -= 1;
        next();
      });
    }
  };

  return (work) => {
    let job;
    const promise = new Promise((resolve, reject) => {
      job = { work, resolve, reject };
      waiting.push(job);
    });
    next();
    return {
      promise,
      cancel: () => {
        const at = waiting.indexOf(job);
        if (at !== -1) waiting.splice(at, 1);
      },
    };
  };
}

export const queueImage = makeQueue(3);
/** Opening a video is much heavier, enough to make scrolling stutter when several do it together. */
export const queueVideo = makeQueue(1);

function shrink(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const scale = Math.max(WIDTH / width, HEIGHT / height);
  const [w, h] = [width * scale, height * scale];
  canvas.getContext('2d').drawImage(source, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

const loaded = (element, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Took too long to load')), LOAD_TIMEOUT);
    element.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
    element.addEventListener('error', () => (clearTimeout(timer), reject(new Error('Could not be read'))), { once: true });
  });

/** The first frame of a video. */
export async function stillOfVideo(url) {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous'; // a canvas can't be read back without it
  video.muted = true;
  video.preload = 'metadata';
  const ready = loaded(video, 'loadeddata');
  video.src = url;
  try {
    await ready;
    return shrink(video, video.videoWidth, video.videoHeight);
  } finally {
    // Frees the decoder now instead of whenever the element is collected.
    video.removeAttribute('src');
    video.load();
  }
}

export async function stillOfImage(url) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  return shrink(image, image.naturalWidth, image.naturalHeight);
}

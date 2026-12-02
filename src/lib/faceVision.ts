/**
 * Real-time client-side computer vision engine for facial ROI detection,
 * 64-dimensional spatial-spectral biometric descriptor extraction,
 * blink detection, head-turn yaw estimation, and static-photo motion analysis.
 */

export interface FrameVisionResult {
  faceDetected: boolean;
  skinCoverage: number;
  centerX: number; // normalized [0, 1]
  centerY: number; // normalized [0, 1]
  yawOffset: number; // negative = turned left, positive = turned right
  eyeContrastScore: number; // drops sharply during a blink
  motionScore: number; // inter-frame pixel diff inside ROI
  grayBuffer: Uint8Array;
  descriptor: number[] | null;
}

const PROC_W = 160;
const PROC_H = 120;

export function analyzeVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  prevGray?: Uint8Array
): FrameVisionResult {
  canvas.width = PROC_W;
  canvas.height = PROC_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      faceDetected: false,
      skinCoverage: 0,
      centerX: 0.5,
      centerY: 0.5,
      yawOffset: 0,
      eyeContrastScore: 0,
      motionScore: 0,
      grayBuffer: new Uint8Array(PROC_W * PROC_H),
      descriptor: null,
    };
  }

  ctx.drawImage(video, 0, 0, PROC_W, PROC_H);
  const imageData = ctx.getImageData(0, 0, PROC_W, PROC_H);
  const data = imageData.data;
  const gray = new Uint8Array(PROC_W * PROC_H);

  // Generous central inspection window (10%..90% X, 5%..95% Y)
  const xStart = Math.floor(PROC_W * 0.1);
  const xEnd = Math.floor(PROC_W * 0.9);
  const yStart = Math.floor(PROC_H * 0.05);
  const yEnd = Math.floor(PROC_H * 0.95);

  let skinCount = 0;
  let sumX = 0;
  let sumY = 0;
  let minX = PROC_W;
  let maxX = 0;
  let minY = PROC_H;
  let maxY = 0;
  let totalRoiPixels = 0;

  let motionSum = 0;
  let motionPixels = 0;

  for (let y = 0; y < PROC_H; y++) {
    for (let x = 0; x < PROC_W; x++) {
      const idx = y * PROC_W + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      gray[idx] = lum;

      if (x >= xStart && x <= xEnd && y >= yStart && y <= yEnd) {
        totalRoiPixels++;
        if (prevGray) {
          motionSum += Math.abs(lum - prevGray[idx]);
          motionPixels++;
        }

        // Use broad chrominance bounds so shadows and camera white balance do
        // not exclude darker skin tones or backlit faces.
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const warmSkinTone = r > g * 0.9 && g > b * 0.85 && r - b >= 4;
        if (
          warmSkinTone &&
          cb >= 60 &&
          cb <= 145 &&
          cr >= 115 &&
          cr <= 190 &&
          lum > 20
        ) {
          skinCount++;
          sumX += x;
          sumY += y;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  const skinCoverage = totalRoiPixels > 0 ? skinCount / totalRoiPixels : 0;
  const motionScore = motionPixels > 0 ? motionSum / motionPixels : 0;

  const faceWidth = maxX - minX;
  const faceHeight = maxY - minY;
  const cx = skinCount > 0 ? sumX / skinCount : PROC_W / 2;
  const cy = skinCount > 0 ? sumY / skinCount : PROC_H / 2;

  // Keep the presence gate tolerant; identity is still decided by the server
  // descriptor match and liveness challenge.
  const faceDetected =
    skinCoverage >= 0.015 &&
    faceWidth > 18 &&
    faceHeight > 22;

  if (!faceDetected) {
    return {
      faceDetected: false,
      skinCoverage,
      centerX: 0.5,
      centerY: 0.5,
      yawOffset: 0,
      eyeContrastScore: 0,
      motionScore,
      grayBuffer: gray,
      descriptor: null,
    };
  }

  const centerX = cx / PROC_W;
  const centerY = cy / PROC_H;

  // Expand bounding box slightly to cover full face geometry
  const boxW = Math.max(24, maxX - minX);
  const boxH = Math.max(30, maxY - minY);
  const faceX0 = Math.max(0, Math.floor(minX));
  const faceY0 = Math.max(0, Math.floor(minY));

  // Eye band: 22% to 44% from top of detected face box
  const eyeY0 = Math.min(PROC_H - 2, faceY0 + Math.floor(boxH * 0.22));
  const eyeY1 = Math.min(PROC_H - 1, faceY0 + Math.floor(boxH * 0.45));
  const eyeX0 = Math.min(PROC_W - 2, faceX0 + Math.floor(boxW * 0.15));
  const eyeX1 = Math.min(PROC_W - 1, faceX0 + Math.floor(boxW * 0.85));

  // Vertical gradient energy inside eye band (drops sharply when eyelids close)
  let eyeGradSum = 0;
  let eyeCount = 0;
  for (let y = eyeY0; y < eyeY1; y++) {
    for (let x = eyeX0; x < eyeX1; x++) {
      const idx = y * PROC_W + x;
      const belowIdx = (y + 1) * PROC_W + x;
      eyeGradSum += Math.abs(gray[idx] - gray[belowIdx]);
      eyeCount++;
    }
  }
  const eyeContrastScore = eyeCount > 0 ? eyeGradSum / eyeCount : 0;

  // Compute left-vs-right face symmetry & center offset for head yaw estimation
  let leftEnergy = 0;
  let rightEnergy = 0;
  const midX = Math.floor(cx);
  for (let y = faceY0; y < Math.min(PROC_H, faceY0 + boxH); y++) {
    for (let x = faceX0; x < Math.min(PROC_W, faceX0 + boxW); x++) {
      const lum = gray[y * PROC_W + x];
      if (x < midX) leftEnergy += lum;
      else rightEnergy += lum;
    }
  }
  const totalEnergy = leftEnergy + rightEnergy || 1;
  const asym = (rightEnergy - leftEnergy) / totalEnergy;
  const yawOffset = centerX - 0.5 + asym * 0.35;

  // Extract 64-dimensional normalized spatial-spectral biometric descriptor (8x8 grid over face ROI)
  const grid = 8;
  const rawVec: number[] = [];
  let meanLum = 0;
  let lumCount = 0;
  for (let y = faceY0; y < Math.min(PROC_H, faceY0 + boxH); y++) {
    for (let x = faceX0; x < Math.min(PROC_W, faceX0 + boxW); x++) {
      meanLum += gray[y * PROC_W + x];
      lumCount++;
    }
  }
  meanLum = lumCount > 0 ? meanLum / lumCount : 128;

  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const cx0 = faceX0 + Math.floor((gx * boxW) / grid);
      const cx1 = Math.min(PROC_W - 1, faceX0 + Math.floor(((gx + 1) * boxW) / grid));
      const cy0 = faceY0 + Math.floor((gy * boxH) / grid);
      const cy1 = Math.min(PROC_H - 1, faceY0 + Math.floor(((gy + 1) * boxH) / grid));

      let cellDiff = 0;
      let cellGrad = 0;
      let cellN = 0;
      for (let y = cy0; y <= cy1; y++) {
        for (let x = cx0; x <= cx1; x++) {
          const idx = y * PROC_W + x;
          const lum = gray[idx];
          cellDiff += lum - meanLum;
          if (x + 1 < PROC_W && y + 1 < PROC_H) {
            cellGrad +=
              Math.abs(gray[idx + 1] - lum) +
              Math.abs(gray[idx + PROC_W] - lum);
          }
          cellN++;
        }
      }
      const normDiff = cellN > 0 ? cellDiff / (cellN * 64) : 0;
      const normGrad = cellN > 0 ? cellGrad / (cellN * 64) : 0;
      // Combine lighting-invariant relative luminance + edge structure
      rawVec.push(normDiff * 0.7 + normGrad * 0.3);
    }
  }

  // L2 Normalize descriptor vector
  const norm = Math.sqrt(rawVec.reduce((acc, v) => acc + v * v, 0)) || 1;
  const descriptor = rawVec.map((v) => Number((v / norm).toFixed(6)));

  return {
    faceDetected,
    skinCoverage,
    centerX,
    centerY,
    yawOffset,
    eyeContrastScore,
    motionScore,
    grayBuffer: gray,
    descriptor,
  };
}

/**
 * Averages multiple captured descriptors for stable enrollment.
 */
export function averageDescriptors(vectors: number[][]): number[] {
  if (vectors.length === 0) return [];
  const len = vectors[0].length;
  const sum = new Array(len).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < len; i++) {
      sum[i] += vec[i] || 0;
    }
  }
  const norm = Math.sqrt(sum.reduce((acc, v) => acc + v * v, 0)) || 1;
  return sum.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Computes cosine similarity [-1, 1] between two equal-length descriptor vectors.
 */
export function cosineSimilarityVectors(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

import { useCallback, useRef, useState, useEffect } from 'react';
import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-converter';
import * as poseDetection from '@tensorflow-models/pose-detection';
import type { PoseLandmark } from '@/lib/types';

export type PoseDetectorType = 'mediapipe' | 'tfjs';

interface UsePoseDetectionOptions {
  onFrame?: (landmarks: PoseLandmark[], fps: number) => void;
}

export function usePoseDetection(options?: UsePoseDetectionOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectorRef = useRef<poseDetection.PoseDetector | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastFrameTime = useRef<number>(0);
  const fpsBufferRef = useRef<number[]>([]);
  const runningRef = useRef(false);
  const onFrameRef = useRef(options?.onFrame);
  const [isReady, setIsReady] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(0);

  useEffect(() => {
    onFrameRef.current = options?.onFrame;
  }, [options?.onFrame]);

  const initCamera = useCallback(async (): Promise<MediaStream> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        facingMode: 'user',
      },
      audio: false,
    });
    streamRef.current = stream;
    return stream;
  }, []);

  const initDetector = useCallback(async () => {
    await tf.setBackend('webgl');
    await tf.ready();

    const model = poseDetection.SupportedModels.MoveNet;
    const detector = await poseDetection.createDetector(model, {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      enableSmoothing: true,
    });
    detectorRef.current = detector;
  }, []);

  const drawSkeleton = useCallback(
    (landmarks: PoseLandmark[], ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const connections = landmarks.length <= 17
        ? [
            [5, 6], // shoulders
            [5, 7], [7, 9], // left arm
            [6, 8], [8, 10], // right arm
            [5, 11], [6, 12], [11, 12], // torso
            [11, 13], [13, 15], // left leg
            [12, 14], [14, 16], // right leg
          ]
        : [
            [11, 12],
            [11, 13], [13, 15],
            [12, 14], [14, 16],
            [11, 23], [12, 24], [23, 24],
            [23, 25], [25, 27], [27, 29],
            [24, 26], [26, 28], [28, 30],
          ];

      ctx.clearRect(0, 0, width, height);

      // Draw connections
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'hsl(158, 84%, 46%)';
      ctx.shadowColor = 'hsl(158, 84%, 46%)';
      ctx.shadowBlur = 8;

      for (const [a, b] of connections) {
        const la = landmarks[a];
        const lb = landmarks[b];
        if (la && lb && la.visibility > 0.25 && lb.visibility > 0.25) {
          ctx.beginPath();
          ctx.moveTo(la.x * width, la.y * height);
          ctx.lineTo(lb.x * width, lb.y * height);
          ctx.stroke();
        }
      }

      ctx.shadowBlur = 0;

      // Draw landmarks
      for (let i = 0; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (lm.visibility < 0.25) continue;
        const x = lm.x * width;
        const y = lm.y * height;
        const isKey = landmarks.length <= 17
          ? [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].includes(i)
          : [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].includes(i);
        ctx.fillStyle = isKey ? 'hsl(199, 89%, 52%)' : 'hsl(158, 84%, 46%)';
        ctx.beginPath();
        ctx.arc(x, y, isKey ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    []
  );

  const detectLoop = useCallback(async () => {
    if (!runningRef.current || !detectorRef.current || !videoRef.current || !canvasRef.current) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video.readyState >= 2) {
      try {
        const poses = await detectorRef.current.estimatePoses(video, {
          maxPoses: 1,
          flipHorizontal: false,
        });

        if (poses.length > 0 && poses[0].keypoints) {
          const landmarks: PoseLandmark[] = poses[0].keypoints.map((kp) => ({
            x: kp.x / video.videoWidth,
            y: kp.y / video.videoHeight,
            z: kp.z ?? 0,
            visibility: kp.score ?? 0,
            name: kp.name,
          }));

          const ctx = canvas.getContext('2d');
          if (ctx) {
            drawSkeleton(landmarks, ctx, canvas.width, canvas.height);
          }

          // FPS calculation
          const now = performance.now();
          if (lastFrameTime.current > 0) {
            const delta = now - lastFrameTime.current;
            const currentFps = 1000 / delta;
            fpsBufferRef.current.push(currentFps);
            if (fpsBufferRef.current.length > 30) fpsBufferRef.current.shift();
            const avgFps = fpsBufferRef.current.reduce((a, b) => a + b, 0) / fpsBufferRef.current.length;
            setFps(Math.round(avgFps));
            if (onFrameRef.current) onFrameRef.current(landmarks, Math.round(avgFps));
          }
          lastFrameTime.current = now;
        } else {
          const ctx = canvas.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      } catch (err) {
        console.error('Detection error:', err);
      }
    }

    rafRef.current = requestAnimationFrame(detectLoop);
  }, [drawSkeleton]);

  const setOnFrame = useCallback((cb: (landmarks: PoseLandmark[], fps: number) => void) => {
    onFrameRef.current = cb;
  }, []);

  const start = useCallback(async (videoEl: HTMLVideoElement, canvasEl: HTMLCanvasElement, customOnFrame?: (landmarks: PoseLandmark[], fps: number) => void) => {
    setError(null);
    videoRef.current = videoEl;
    canvasRef.current = canvasEl;
    if (customOnFrame) {
      onFrameRef.current = customOnFrame;
    }

    try {
      const stream = await initCamera();
      videoEl.srcObject = stream;
      await videoEl.play();

      canvasEl.width = videoEl.videoWidth || 640;
      canvasEl.height = videoEl.videoHeight || 480;

      if (!detectorRef.current) {
        await initDetector();
      }

      setIsReady(true);
      runningRef.current = true;
      setIsRunning(true);
      lastFrameTime.current = 0;
      fpsBufferRef.current = [];
      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start camera';
      setError(msg);
      setIsRunning(false);
    }
  }, [initCamera, initDetector, detectLoop]);

  const stop = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    setFps(0);
  }, []);

  useEffect(() => {
    return () => {
      runningRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (detectorRef.current) {
        detectorRef.current.dispose();
        detectorRef.current = null;
      }
    };
  }, []);

  return { start, stop, setOnFrame, isReady, isRunning, error, fps, videoRef, canvasRef };
}

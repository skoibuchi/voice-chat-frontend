"use client";

import { useEffect, useRef, useState } from "react";

export default function AudioMeter({ stream }: { stream: MediaStream | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [volume, setVolume] = useState(0);

  useEffect(() => {
    if (!stream) return;
    
    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    let animationId: number;

    const draw = () => {
      analyser.getByteFrequencyData(dataArray);
      // 音量の平均を計算
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
      const avg = sum / dataArray.length;
      setVolume(avg / 255); // 0〜1

      // Canvas に描画
      if (canvasRef.current) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "green";
          ctx.fillRect(0, canvas.height * (1 - avg / 255), canvas.width, canvas.height * (avg / 255));
        }
      }

      animationId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
      analyser.disconnect();
      source.disconnect();
      audioCtx.close();
    };
  }, [stream]);

  return (
    <div>
      <canvas ref={canvasRef} width={100} height={20} className="border" />
      <p className="text-sm">Volume: {(volume * 100).toFixed(0)}%</p>
    </div>
  );
}

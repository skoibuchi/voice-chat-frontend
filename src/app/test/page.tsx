"use client";
import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

export default function VoiceTestPage() {
  const localAudioRef = useRef<HTMLAudioElement>(null);
  const socketRef = useRef<any>(null);

  useEffect(() => {
    socketRef.current = io("http://localhost:5000");

    async function start() {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (localAudioRef.current) localAudioRef.current.srcObject = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = async (e) => {
        const arrayBuffer = await e.data.arrayBuffer();
        const audioBytes = new Uint8Array(arrayBuffer); // 簡易
        socketRef.current.emit("voice", { audio_bytes: audioBytes });
      };
      mediaRecorder.start(1000); // 1秒ごとに送信

      socketRef.current.on("tts_audio", (data: any) => {
        const audioBlob = new Blob([data.audio_bytes], { type: "audio/wav" });
        const url = URL.createObjectURL(audioBlob);
        const audio = new Audio(url);
        audio.play();
      });
    }

    start();
  }, []);

  return <audio ref={localAudioRef} autoPlay muted />;
}

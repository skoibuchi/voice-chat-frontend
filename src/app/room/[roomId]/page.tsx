"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { io, Socket } from "socket.io-client";
import AudioMeter from "@/components/AudioMeter";

export default function RoomPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const roomId = params.roomId as string;
  const name = searchParams.get("name") || "Anonymous";

  const [participants, setParticipants] = useState<string[]>([]);
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});
  const [voiceChangerOn, setVoiceChangerOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const localAudioRef = useRef<HTMLAudioElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const destinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);

  // --- 自分の発話検知 ---
  useEffect(() => {
    if (!localStream) return;

    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const source = audioCtx.createMediaStreamSource(localStream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    const data = new Uint8Array(analyser.fftSize);
    source.connect(analyser);

    const checkSpeaking = () => {
      analyser.getByteTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((sum, v) => sum + (v - 128) ** 2, 0) / data.length);
      setSpeakingMap(prev => ({ ...prev, [name]: rms > 10 }));
      requestAnimationFrame(checkSpeaking);
    };

    checkSpeaking();
  }, [localStream, name]);

  useEffect(() => {
    if (!roomId) return;

    const socket = io("http://localhost:5000");
    socketRef.current = socket;

    async function setup() {
      // --- 1. ローカルマイク取得 ---
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setLocalStream(stream);
      if (localAudioRef.current) localAudioRef.current.srcObject = stream;

      // --- 2. PeerConnection 作成 ---
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
      pcRef.current = pc;

      // --- 3. ボイスチェンジャー設定 ---
      const audioCtx = audioCtxRef.current || new AudioContext();
      const gainNode = audioCtx.createGain();
      gainNodeRef.current = gainNode;
      const destination = audioCtx.createMediaStreamDestination();
      destinationRef.current = destination;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(gainNode).connect(destination);
      setProcessedStream(destination.stream);

      // --- 4. PeerConnection にトラック追加 ---
      destination.stream.getTracks().forEach(track => pc.addTrack(track, destination.stream));

      // --- 5. Remote Audio受信 ---
      pc.ontrack = (event) => {
        setRemoteStream(event.streams[0]);
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = event.streams[0];

        // Remote発話検知
        const remoteAudioCtx = new AudioContext();
        const remoteSource = remoteAudioCtx.createMediaStreamSource(event.streams[0]);
        const remoteAnalyser = remoteAudioCtx.createAnalyser();
        remoteAnalyser.fftSize = 256;
        const remoteData = new Uint8Array(remoteAnalyser.fftSize);
        remoteSource.connect(remoteAnalyser);

        const checkRemoteSpeaking = () => {
          remoteAnalyser.getByteTimeDomainData(remoteData);
          const rms = Math.sqrt(remoteData.reduce((sum, v) => sum + (v - 128) ** 2, 0) / remoteData.length);
          setSpeakingMap(prev => ({ ...prev, ["Remote"]: rms > 10 }));
          requestAnimationFrame(checkRemoteSpeaking);
        };
        checkRemoteSpeaking();
      };

      // --- 6. ICE Candidate ---
      pc.onicecandidate = (event) => {
        if (event.candidate) socket.emit("signal", { room: roomId, type: "candidate", data: event.candidate });
      };

      // --- 7. シグナリング ---
      socket.on("signal", async (msg: any) => {
        if (!pcRef.current) return;
        const { type, data } = msg;

        if (type === "offer") {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data));
          const answer = await pcRef.current.createAnswer();
          await pcRef.current.setLocalDescription(answer);
          socket.emit("signal", { room: roomId, type: "answer", data: answer });
        } else if (type === "answer") {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(data));
        } else if (type === "candidate") {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(data));
        }
      });

      // --- 8. ルーム参加 ---
      socket.emit("join", { room: roomId, name });

      // --- 9. 参加者リスト ---
      socket.on("participants", (list: string[]) => setParticipants(list));

      setIsConnected(true);
    }

    setup();

    return () => {
      pcRef.current?.close();
      socket.disconnect();
      audioCtxRef.current?.close();
    };
  }, [roomId, name]);

  // --- マイク ON/OFF ---
  const toggleMic = () => {
    if (!localStream) return;
    localStream.getAudioTracks().forEach(track => (track.enabled = !micOn));
    setMicOn(prev => !prev);
  };

  // --- ボイスチェンジャー切替 ---
  const toggleVoiceChanger = () => {
    if (!gainNodeRef.current) return;
    setVoiceChangerOn(prev => !prev);
    gainNodeRef.current.gain.value = !voiceChangerOn ? 1.5 : 1.0;
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Room: {roomId}</h1>
      <p>{isConnected ? "✅ Connected" : "⏳ Connecting..."}</p>

      <div className="flex space-x-4">
        <div>
          <h2 className="font-semibold">Participants</h2>
          <ul className="list-disc pl-5">
            {participants.map((p) => (
              <li key={p}>
                {p} {speakingMap[p] ? "💬" : ""}
              </li>
            ))}
            {remoteStream && !participants.includes("Remote") && (
              <li key="Remote">
                Remote {speakingMap["Remote"] ? "💬" : ""}
              </li>
            )}
          </ul>
        </div>

        <div className="space-y-2">
          <div>
            <button
              className={`px-3 py-1 rounded ${voiceChangerOn ? "bg-green-500" : "bg-gray-400"}`}
              onClick={toggleVoiceChanger}
            >
              {voiceChangerOn ? "Voice Changer ON" : "Voice Changer OFF"}
            </button>
          </div>

          <div>
            <button
              className={`px-3 py-1 rounded ${micOn ? "bg-green-500" : "bg-red-500"}`}
              onClick={toggleMic}
            >
              {micOn ? "Mic ON" : "Mic OFF"}
            </button>
          </div>

          <div>
            <div className="text-sm text-gray-500">🎙 Local Audio</div>
            <audio ref={localAudioRef} autoPlay muted className="w-64 border rounded" />
            <AudioMeter stream={processedStream} />
          </div>

          <div>
            <div className="text-sm text-gray-500">🔊 Remote Audio</div>
            <audio ref={remoteAudioRef} autoPlay className="w-64 border rounded" />
            <AudioMeter stream={remoteStream} />
          </div>
        </div>
      </div>
    </div>
  );
}

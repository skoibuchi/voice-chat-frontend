"use client";
import { Socket } from "socket.io-client";

export async function createPeerConnection(
  socket: Socket,
  roomId: string,
  localStream: MediaStream,
  onRemoteStream: (stream: MediaStream) => void
) {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });

  // 自分の音声を送信
  localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

  // 相手の音声を受信
  pc.ontrack = (event) => {
    onRemoteStream(event.streams[0]);
  };

  // ICE candidate を送信
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit("candidate", { roomId, candidate: event.candidate });
    }
  };

  // シグナリング受信
  socket.on("offer", async (offer) => {
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit("answer", { roomId, answer });
  });

  socket.on("answer", async (answer) => {
    await pc.setRemoteDescription(new RTCSessionDescription(answer));
  });

  socket.on("candidate", async (candidate) => {
    await pc.addIceCandidate(new RTCIceCandidate(candidate));
  });

  return pc;
}

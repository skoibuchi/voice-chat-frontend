"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RoomsPage() {
  const [roomName, setRoomName] = useState("");
  const [name, setName] = useState("");
  const [rooms, setRooms] = useState<string[]>(["test"]); // 仮
  const router = useRouter();

  const joinRoom = () => {
    if (!roomName || !name) return;
    if (!rooms.includes(roomName)) setRooms(prev => [...prev, roomName]);
    router.push(`/room/${roomName}?name=${encodeURIComponent(name)}`);
  };

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Rooms</h1>
      <div className="flex space-x-2">
        <input
          type="text"
          placeholder="Your name"
          value={name}
          onChange={e => setName(e.target.value)}
          className="border p-1 rounded"
        />
        <input
          type="text"
          placeholder="Room name"
          value={roomName}
          onChange={e => setRoomName(e.target.value)}
          className="border p-1 rounded"
        />
        <button
          onClick={joinRoom}
          className="bg-blue-500 text-white px-3 py-1 rounded"
        >
          Create / Join
        </button>
      </div>

      <ul className="space-y-1">
        {rooms.map(room => (
          <li key={room}>
            <button
              onClick={() => router.push(`/room/${room}?name=${encodeURIComponent(name)}`)}
              className="underline text-blue-600"
            >
              {room}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

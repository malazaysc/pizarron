"use client";

import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { getRandomColor } from "@pizarron/lib";

export default function JoinPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.id as string;

  const [name, setName] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  const handleJoin = () => {
    if (!name.trim()) return;

    setIsJoining(true);
    const color = getRandomColor();

    // Store user info in sessionStorage
    sessionStorage.setItem("pizarron_user", JSON.stringify({ name: name.trim(), color }));

    router.push(`/board/${sessionId}`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full">
        <h1 className="text-3xl font-bold text-gray-900 mb-2 text-center">
          Join Board
        </h1>
        <p className="text-gray-600 text-center mb-2">
          Board ID: <span className="font-mono text-sm">{sessionId}</span>
        </p>
        <p className="text-gray-500 text-sm text-center mb-8">
          Enter your name to start collaborating
        </p>

        <div className="space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Your name
            </label>
            <input
              id="name"
              type="text"
              placeholder="e.g. John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && handleJoin()}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
              autoFocus
              maxLength={50}
            />
          </div>

          <button
            onClick={handleJoin}
            disabled={!name.trim() || isJoining}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isJoining ? "Joining..." : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}

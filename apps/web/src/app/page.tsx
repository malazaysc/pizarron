"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc";

export default function Home() {
  const router = useRouter();
  const [joinId, setJoinId] = useState("");
  const createSession = trpc.session.create.useMutation();

  const handleCreate = async () => {
    const result = await createSession.mutateAsync();
    router.push(`/board/${result.id}/join`);
  };

  const handleJoin = () => {
    if (joinId.trim()) {
      router.push(`/board/${joinId.trim()}/join`);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full">
        <h1 className="text-4xl font-bold text-gray-900 mb-2 text-center">
          Pizarron
        </h1>
        <p className="text-gray-600 text-center mb-8">
          Real-time collaborative whiteboard
        </p>

        <div className="space-y-4">
          <button
            onClick={handleCreate}
            disabled={createSession.isPending}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {createSession.isPending ? "Creating..." : "Create New Board"}
          </button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-300" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white text-gray-500">or</span>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              placeholder="Enter board ID"
              value={joinId}
              onChange={(e) => setJoinId(e.target.value)}
              onKeyPress={(e) => e.key === "Enter" && handleJoin()}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
            />
            <button
              onClick={handleJoin}
              disabled={!joinId.trim()}
              className="w-full bg-gray-100 hover:bg-gray-200 text-gray-900 font-semibold py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Join Existing Board
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

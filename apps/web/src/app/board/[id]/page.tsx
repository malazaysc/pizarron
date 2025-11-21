"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CollaborativeBoard } from "@/components/CollaborativeBoard";

export default function BoardPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = params.id as string;

  const [userData, setUserData] = useState<{ name: string; color: string } | null>(null);

  useEffect(() => {
    // Check if user has joined
    const stored = sessionStorage.getItem("pizarron_user");
    if (!stored) {
      router.push(`/board/${sessionId}/join`);
      return;
    }

    try {
      const parsed = JSON.parse(stored);
      setUserData(parsed);
    } catch {
      router.push(`/board/${sessionId}/join`);
    }
  }, [sessionId, router]);

  if (!userData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden">
      <CollaborativeBoard sessionId={sessionId} userName={userData.name} userColor={userData.color} />
    </div>
  );
}

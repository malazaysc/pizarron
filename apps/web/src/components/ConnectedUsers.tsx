"use client";

import { useEffect, useState } from "react";
import * as awarenessProtocol from "y-protocols/awareness";

interface ConnectedUser {
  clientId: number;
  name: string;
  color: string;
}

interface Props {
  awareness: awarenessProtocol.Awareness | null;
  currentUserName: string;
}

export function ConnectedUsers({ awareness, currentUserName }: Props) {
  const [users, setUsers] = useState<ConnectedUser[]>([]);

  useEffect(() => {
    if (!awareness) return;

    const updateUsers = () => {
      const states = awareness.getStates();
      const connectedUsers: ConnectedUser[] = [];

      states.forEach((state, clientId) => {
        if (state.user) {
          connectedUsers.push({
            clientId,
            name: state.user.name || "Anonymous",
            color: state.user.color || "#000000",
          });
        }
      });

      // Sort users: current user first, then alphabetically
      connectedUsers.sort((a, b) => {
        if (a.name === currentUserName) return -1;
        if (b.name === currentUserName) return 1;
        return a.name.localeCompare(b.name);
      });

      setUsers(connectedUsers);
    };

    // Initial update
    updateUsers();

    // Listen for changes
    awareness.on("change", updateUsers);

    return () => {
      awareness.off("change", updateUsers);
    };
  }, [awareness, currentUserName]);

  if (users.length === 0) {
    return null;
  }

  // Generate initials from name
  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Get contrasting text color for avatar background
  const getTextColor = (hexColor: string) => {
    const rgb = parseInt(hexColor.slice(1), 16);
    const r = (rgb >> 16) & 0xff;
    const g = (rgb >> 8) & 0xff;
    const b = (rgb >> 0) & 0xff;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luma > 128 ? "#000000" : "#ffffff";
  };

  return (
    <div className="absolute top-4 left-4 z-10">
      <div className="bg-white rounded-lg shadow-lg p-3 min-w-[200px]">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-700">
            Connected Users
          </h3>
          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
            {users.length}
          </span>
        </div>

        <div className="space-y-2">
          {users.map((user) => (
            <div
              key={user.clientId}
              className="flex items-center gap-2 p-1.5 rounded hover:bg-gray-50 transition-colors"
            >
              {/* Avatar */}
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{
                  backgroundColor: user.color,
                  color: getTextColor(user.color),
                }}
              >
                {getInitials(user.name)}
              </div>

              {/* Name */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {user.name}
                  {user.name === currentUserName && (
                    <span className="ml-1 text-xs text-gray-500">(you)</span>
                  )}
                </p>
              </div>

              {/* Status indicator */}
              <div className="w-2 h-2 bg-green-500 rounded-full flex-shrink-0"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

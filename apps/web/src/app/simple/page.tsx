"use client";

import { useState } from "react";

export default function SimplePage() {
  const [count, setCount] = useState(0);

  return (
    <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>
      <h1>Simple Test Page</h1>
      <p>If you can see this and interact with it, React is working.</p>
      <button
        onClick={() => setCount(count + 1)}
        style={{
          padding: '10px 20px',
          fontSize: '16px',
          cursor: 'pointer',
          marginTop: '20px'
        }}
      >
        Clicked {count} times
      </button>
    </div>
  );
}

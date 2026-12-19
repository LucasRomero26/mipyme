"use client";

import { useEffect, useRef, useState } from "react";

const MESSAGE_MS = 5000;

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// One short message at a time. VoiceOver skips a message identical to the last one, so a repeat gets an invisible
// no-break space.
export function useMessage() {
  const [text, setText] = useState("");
  const last = useRef("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (next: string) => {
    const announced = next === last.current ? `${next}\u00A0` : next;
    last.current = announced;
    window.clearTimeout(timer.current);
    setText(announced);
    timer.current = window.setTimeout(() => setText(""), MESSAGE_MS);
  };
  return { text, show };
}

// Always in the page, so screen readers announce what is written into it.
export function Toast({ text }: { text: string }) {
  return (
    <p className={text ? "toast on" : "toast"} role="status">
      {text}
    </p>
  );
}

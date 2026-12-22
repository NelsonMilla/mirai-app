'use client';
// Rauno's copy-confirm: the label swaps to "Copied" for 1.5s. Replaces a share widget.
import { useState } from 'react';

function interviewLink() {
  const { origin, pathname, hash } = location;
  const base = origin + pathname;
  if (!hash) return base;
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return base;
  }
  return document.getElementById(id)?.matches('.prose h2') ? base + hash : base;
}

export function CopyLink({ className = '', preserveSection }: { className?: string; preserveSection?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preserveSection ? interviewLink() : location.href.split('#')[0]);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch { /* clipboard blocked: leave the label as is */ }
  };
  return (
    <button type="button" className={`copyLink ${className}`} onClick={copy} aria-live="polite">
      {done ? 'Copied ✓' : 'Copy link'}
    </button>
  );
}

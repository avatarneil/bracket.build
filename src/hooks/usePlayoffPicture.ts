"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayoffPicture } from "@/lib/playoff-picture/types";

export function usePlayoffPicture() {
  const [picture, setPicture] = useState<PlayoffPicture | null>(null);
  const [hasError, setHasError] = useState(false);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      const response = await fetch("/api/playoff-picture");
      if (!response.ok) throw new Error(`Playoff picture request failed: ${response.status}`);
      const next: PlayoffPicture = await response.json();
      if (requestId !== requestIdRef.current) return;
      setPicture(next);
      setHasError(false);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Failed to load the playoff picture:", error);
      setHasError(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const interval = window.setInterval(refreshIfVisible, 60_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      requestIdRef.current += 1;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  return {
    picture,
    hasError,
    retry: () => {
      setHasError(false);
      void load();
    },
  };
}

// src/audio/MusicProvider.tsx
import React, { createContext, useContext, useRef, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";

type MusicCtx = {
  playing: boolean;
  muted: boolean;
  volume: number;
  playBgm: () => Promise<void>;
  stopBgm: () => void;
  toggleMute: () => void;
  setVolume: (v: number) => void;
};

const Ctx = createContext<MusicCtx>({
  playing: false,
  muted: false,
  volume: 0.5,
  playBgm: async () => {},
  stopBgm: () => {},
  toggleMute: () => {},
  setVolume: () => {},
});

export const useMusic = () => useContext(Ctx);

export default function MusicProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wasPlayingOnHide = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem("bgmMuted") === "1");
  const [volume, setVol] = useState(() => {
    const saved = Number(localStorage.getItem("bgmVolume"));
    if (!Number.isFinite(saved) || saved <= 0) {
      localStorage.setItem("bgmVolume", "0.5"); // ✅ 자동 기본값 설정
      return 0.5;
    }
    return Math.max(0, Math.min(1, saved));
  });

  // 현재 경로에 맞는 트랙 결정
  const pickSrc = (pathname: string) =>
    pathname.startsWith("/game") ? "/audio/bgm_game.mp3" : "/audio/bgm_home.mp3";

  // 오디오 지연 생성 (필요할 때만)
  const ensureAudio = (src?: string) => {
    if (!audioRef.current) {
      const a = new Audio(src ?? pickSrc(location.pathname));
      a.loop = true;
      a.preload = "auto";
      a.volume = volume;
      a.muted = muted;
      audioRef.current = a;
    }
    return audioRef.current!;
  };

  // 로컬 저장
  useEffect(() => localStorage.setItem("bgmMuted", muted ? "1" : "0"), [muted]);
  useEffect(() => localStorage.setItem("bgmVolume", String(volume)), [volume]);

  // 탭 숨김/복귀 처리
  useEffect(() => {
    const onVis = () => {
      const a = audioRef.current;
      if (!a) return;
      if (document.hidden) {
        wasPlayingOnHide.current = !a.paused;
        a.pause();
        setPlaying(false);
      } else if (wasPlayingOnHide.current && !muted) {
        a.play().then(() => setPlaying(true)).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [muted]);

  // 자동재생 시도 + 첫 사용자 제스처에서 재생 보장
  useEffect(() => {
    const a = ensureAudio();
    a.muted = true;
    a.volume = volume;
    const tryPlay = () =>
      a.play().then(() => setPlaying(true)).catch(() => { /* autoplay blocked */ });

    tryPlay();

    const onFirstGesture = () => {
      a.muted = muted; // 사용자가 직접 mute 켠 상태면 존중
      a.volume = volume;
      a.play().then(() => setPlaying(true)).catch(() => {});
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    };

    window.addEventListener("pointerdown", onFirstGesture, true);
    window.addEventListener("keydown", onFirstGesture, true);
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 라우트 변경 시 트랙 전환 (부드러운 페이드)
  useEffect(() => {
    const a = ensureAudio();
    const targetSrc = pickSrc(location.pathname);
    if (a.src.endsWith(targetSrc)) return;

    let cancelled = false;
    const fade = async (from: number, to: number, ms = 400) => {
      return new Promise<void>((resolve) => {
        const start = performance.now();
        const tick = (t: number) => {
          if (cancelled) return resolve();
          const p = Math.min(1, (t - start) / ms);
          const val = from + (to - from) * p;
          a.volume = Math.max(0, Math.min(1, val));
          if (p < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
    };

    (async () => {
      const prevVol = volume;
      try {
        await fade(a.volume, 0, 300);
        a.pause();
        a.src = targetSrc;
        a.currentTime = 0;
        // 재생 시도
        await a.play();
        setPlaying(true);
        if (muted) a.muted = true;
        await fade(0, prevVol, 300);
      } catch {
        // 재생이 막힌 경우: 사용자 제스처 때 재시도됨
        setPlaying(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // 재생/정지/음소거/볼륨 API
  const playBgm = async () => {
    const a = ensureAudio();
    try {
      a.muted = muted;
      a.volume = volume;
      await a.play();
      setPlaying(true);
    } catch (err) {
      console.warn("Autoplay blocked. Needs user interaction.", err);
    }
  };

  const stopBgm = () => {
    const a = audioRef.current;
    if (!a) return;
    a.pause();
    a.currentTime = 0;
    setPlaying(false);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  const setVolume = (v: number) => {
    const nv = Math.max(0, Math.min(1, v));
    setVol(nv);
    if (audioRef.current) audioRef.current.volume = nv;
  };

  // 언마운트 정리
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  return (
    <Ctx.Provider value={{ playing, muted, volume, playBgm, stopBgm, toggleMute, setVolume }}>
      {children}
    </Ctx.Provider>
  );
}

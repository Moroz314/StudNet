import React, { useRef, useState, useEffect } from 'react';
import { FaPlay, FaPause } from 'react-icons/fa';

const WAVE_BARS = [35, 65, 45, 85, 55, 95, 70, 40, 80, 100, 60, 75, 50, 90, 65, 40, 70, 85, 55, 45, 75, 60, 35, 50];

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function VoiceMessagePlayer({ url, duration = 0, isOwn = false }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration || 0);
  const [playbackRate, setPlaybackRate] = useState(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
    };
  }, [url]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackRate;
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const cycleRate = (e) => {
    e.stopPropagation();
    const next = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const handleSeek = (barIdx) => {
    const audio = audioRef.current;
    if (!audio || !totalDuration) return;
    const nextTime = ((barIdx + 0.5) / WAVE_BARS.length) * totalDuration;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const progress = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  return (
    <div className="flex items-center gap-3 min-w-[230px] max-w-[300px] py-1">
      <audio ref={audioRef} src={url} preload="metadata" />
      <button
        type="button"
        onClick={togglePlay}
        className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 ${
          isOwn
            ? 'bg-white text-purple-600 hover:bg-purple-50'
            : 'bg-purple-600 text-white hover:bg-purple-500'
        }`}
      >
        {isPlaying ? <FaPause className="w-3.5 h-3.5" /> : <FaPlay className="w-3.5 h-3.5 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-end gap-[2.5px] h-7 cursor-pointer">
          {WAVE_BARS.map((height, idx) => {
            const barRatio = idx / WAVE_BARS.length;
            const active = barRatio <= progress;
            return (
              <div
                key={idx}
                onClick={() => handleSeek(idx)}
                style={{ height: `${Math.max(20, height)}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  active
                    ? isOwn
                      ? 'bg-white'
                      : 'bg-purple-500'
                    : isOwn
                    ? 'bg-white/35'
                    : 'bg-gray-400/40 dark:bg-gray-600'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-1 text-[11px] opacity-80">
          <span>{isPlaying || currentTime > 0 ? formatDuration(currentTime) : formatDuration(totalDuration)}</span>
          <button
            type="button"
            onClick={cycleRate}
            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
              isOwn ? 'bg-white/20 hover:bg-white/30' : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
            }`}
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
}

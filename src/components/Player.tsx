import React, { useEffect, useRef, useState, useCallback } from 'react';
import { FixedSizeList as List } from 'react-window';
import { useI18n } from '../i18n';
import { createPortal } from 'react-dom';
import { parseBlob } from 'music-metadata-browser';
import ElasticSlider from './ElasticSlider';
import ShinyText from './ShinyText';
import Kitty from './Kitty';

type Track = {
  title: string;
  artist?: string;
  url: string;
  cover?: string;
  duration?: number;
  filePath?: string; // original fs path (Electron)
  year?: number;
  gain?: number | null;
};

const demoPlaylist: Track[] = [];

declare global {
  interface Window { 
    electronAPI?: { 
      scanAudio: (dir?: string) => Promise<any[]>, 
      probeCover: (file: string) => Promise<string | null>,
      chooseMusicDir: () => Promise<string | null>,
      minimizeWindow: () => Promise<void>,
      maximizeWindow: () => Promise<void>,
      closeWindow: () => Promise<void>,
      readLrc: (file: string) => Promise<string | null>
    } 
  }
}

export default function Player() {
  const { t } = useI18n();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playlist, setPlaylist] = useState<Track[]>(demoPlaylist);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [loop, setLoop] = useState(false);
  const [volOpen, setVolOpen] = useState(false);
  const volTimerRef = useRef<number | null>(null);
  const playerRef = useRef<HTMLDivElement | null>(null);
  const seekRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const rafBeatRef = useRef<number | null>(null);
  const [query, setQuery] = useState('');
  const [queue, setQueue] = useState<number[]>([]);
  const [shuffle, setShuffle] = useState(false);
  const [shuffledIndices, setShuffledIndices] = useState<number[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [currentTheme, setCurrentTheme] = useState('default');
  const [playStats, setPlayStats] = useState<Record<string, number>>({});
  const [savedPlaylists, setSavedPlaylists] = useState<Record<string, Track[]>>({});
  const [hotkeysEnabled, setHotkeysEnabled] = useState(false);
  const [popup, setPopup] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [selectedTracks, setSelectedTracks] = useState<Set<number>>(new Set());

  // Minimal autotag cache (title/artist/cover) persisted in localStorage
  type TagCacheEntry = { title?: string; artist?: string; cover?: string };
  const TAG_CACHE_KEY = 'mp.tagCache';
  const loadTagCache = (): Record<string, TagCacheEntry> => {
    try { const s = localStorage.getItem(TAG_CACHE_KEY); if (s) return JSON.parse(s); } catch {}
    return {};
  };
  const saveTagCache = (cache: Record<string, TagCacheEntry>) => {
    try { localStorage.setItem(TAG_CACHE_KEY, JSON.stringify(cache)); } catch {}
  };
  const getTrackKey = (t: Track): string => (t.filePath || t.url || '').toString();
  const applyCacheToTrack = (t: Track, cache: Record<string, TagCacheEntry>): Track => {
    const k = getTrackKey(t);
    const c = cache[k];
    if (!c) return t;
    return {
      ...t,
      title: t.title || c.title || t.title,
      artist: t.artist || c.artist || t.artist,
      cover: t.cover || c.cover || t.cover,
    };
  };
  const updateCacheFromTrack = (t: Track) => {
    const k = getTrackKey(t); if (!k) return;
    const cache = loadTagCache();
    const prev = cache[k] || {};
    cache[k] = { title: t.title || prev.title, artist: t.artist || prev.artist, cover: t.cover || prev.cover };
    saveTagCache(cache);
  };
  const fillFromFilename = (filePathOrName: string): { title?: string; artist?: string } => {
    const base = filePathOrName.replace(/^.*[\\\/]/, '').replace(/\.[^.]+$/, '');
    const parts = base.split(' - ');
    if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    return { title: base };
  };

  // Show popup notification
  const showPopup = (message: string, type: 'success' | 'info' | 'warning' = 'info') => {
    console.log('showPopup called with:', message, type);
    setPopup({ message, type });
    setTimeout(() => {
      console.log('Hiding popup');
      setPopup(null);
    }, 3000); // Auto-hide after 3 seconds
  };

  // Handle save playlist dialog
  const handleSavePlaylist = () => {
    if (playlistName.trim() && selectedTracks.size > 0) {
      const tracksToSave = Array.from(selectedTracks).map(index => playlist[index]).filter(Boolean);
      const newPlaylists = { ...savedPlaylists, [playlistName.trim()]: tracksToSave };
      setSavedPlaylists(newPlaylists);
      try { localStorage.setItem('mp.savedPlaylists', JSON.stringify(newPlaylists)); } catch {}
      showPopup(`Плейлист "${playlistName.trim()}" сохранен! (${tracksToSave.length} треков)`, 'success');
      setShowSaveDialog(false);
      setPlaylistName('');
      setSelectedTracks(new Set());
    }
  };

  // Toggle track selection
  const toggleTrackSelection = (index: number) => {
    setSelectedTracks(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  // Select all tracks
  const selectAllTracks = () => {
    setSelectedTracks(new Set(playlist.map((_, index) => index)));
  };

  // Clear selection
  const clearSelection = () => {
    setSelectedTracks(new Set());
  };

  // Load persisted volume/index/position/shuffle/notifications
  useEffect(() => {
    try {
      const v = localStorage.getItem('mp.volume');
      if (v) setVolume(Math.min(1, Math.max(0, parseFloat(v))));
      const idx = localStorage.getItem('mp.index');
      if (idx) setIndex(Math.max(0, parseInt(idx)));
      const sh = localStorage.getItem('mp.shuffle');
      if (sh) setShuffle(sh === 'true');
      const notif = localStorage.getItem('mp.notifications');
      if (notif) setNotificationsEnabled(notif === 'true');
      const theme = localStorage.getItem('mp.theme');
      if (theme) {
        setCurrentTheme(theme);
        document.body.className = theme;
      }
      const stats = localStorage.getItem('mp.playStats');
      if (stats) {
        try {
          setPlayStats(JSON.parse(stats));
        } catch {}
      }
      const playlists = localStorage.getItem('mp.savedPlaylists');
      if (playlists) {
        try {
          setSavedPlaylists(JSON.parse(playlists));
        } catch {}
      }
      const hotkeys = localStorage.getItem('mp.hotkeysEnabled');
      if (hotkeys) {
        setHotkeysEnabled(hotkeys === 'true');
      }
    } catch {}
  }, []);

  // Playlist management functions
  const saveCurrentPlaylist = (name: string) => {
    console.log('saveCurrentPlaylist called with:', name, 'playlist length:', playlist.length);
    if (playlist.length === 0) {
      showPopup('Плейлист пуст!', 'warning');
      return;
    }
    const newPlaylists = { ...savedPlaylists, [name]: [...playlist] };
    setSavedPlaylists(newPlaylists);
    try { localStorage.setItem('mp.savedPlaylists', JSON.stringify(newPlaylists)); } catch {}
    console.log('About to show popup for saved playlist');
    showPopup(`Плейлист "${name}" сохранен!`, 'success');
  };

  const loadPlaylist = (name: string) => {
    const playlistToLoad = savedPlaylists[name];
    if (playlistToLoad) {
      setPlaylist(playlistToLoad);
      setIndex(0);
      setIsPlaying(false);
    }
  };

  const deletePlaylist = (name: string) => {
    const newPlaylists = { ...savedPlaylists };
    delete newPlaylists[name];
    setSavedPlaylists(newPlaylists);
    try { localStorage.setItem('mp.savedPlaylists', JSON.stringify(newPlaylists)); } catch {}
  };

  // Update play statistics
  const updatePlayStats = (trackKey: string) => {
    setPlayStats(prev => {
      const newStats = { ...prev, [trackKey]: (prev[trackKey] || 0) + 1 };
      try { localStorage.setItem('mp.playStats', JSON.stringify(newStats)); } catch {}
      return newStats;
    });
  };


  // Show notification for current track
  const showTrackNotification = (track: Track) => {
    if (!notificationsEnabled || !('Notification' in window)) return;
    
    if (Notification.permission === 'granted') {
      new Notification(`🎵 ${track.title}`, {
        body: track.artist ? `by ${track.artist}` : '',
        icon: track.cover || '/icon.png',
        tag: 'music-player',
        silent: true
      });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          showTrackNotification(track);
        }
      });
    }
  };

  // Show notification when track changes and update stats
  useEffect(() => {
    if (playlist.length > 0 && index >= 0 && index < playlist.length) {
      const currentTrack = playlist[index];
      if (currentTrack) {
        showTrackNotification(currentTrack);
        // Update play statistics
        const trackKey = `${currentTrack.title}-${currentTrack.artist}`;
        updatePlayStats(trackKey);
      }
    }
  }, [index, playlist, notificationsEnabled]);

  const rescan = async (dir?: string) => {
    if (!window.electronAPI?.scanAudio) return;
    try {
      const tracks = await window.electronAPI.scanAudio(dir);
      if (Array.isArray(tracks)) {
        const cache = loadTagCache();
        const mapped: Track[] = tracks.map(t => {
          const base: Track = { title: t.title, artist: t.artist, url: t.fileUrl || `file://${t.file}`, cover: t.cover, duration: t.duration, filePath: t.file, year: t.year, gain: t.gain };
          let tr = applyCacheToTrack(base, cache);
          if ((!tr.title || !tr.artist) && t.file) {
            const ff = fillFromFilename(t.file);
            tr = { ...tr, title: tr.title || ff.title || tr.title, artist: tr.artist || ff.artist || tr.artist };
          }
          updateCacheFromTrack(tr);
          return tr;
        });
        setPlaylist(mapped);
        setIndex(0);
        setIsPlaying(false);
        // Generate shuffled indices for shuffle mode
        setShuffledIndices(Array.from({ length: mapped.length }, (_, i) => i).sort(() => Math.random() - 0.5));
      }
    } catch {}
  };

  // Shuffle function
  const toggleShuffle = () => {
    const newShuffle = !shuffle;
    setShuffle(newShuffle);
    if (newShuffle && playlist.length > 0) {
      // Generate new shuffled indices
      setShuffledIndices(Array.from({ length: playlist.length }, (_, i) => i).sort(() => Math.random() - 0.5));
    }
    try { localStorage.setItem('mp.shuffle', String(newShuffle)); } catch {}
  };

  // Get current track index considering shuffle
  const getCurrentIndex = () => {
    if (shuffle && shuffledIndices.length > 0) {
      return shuffledIndices[index];
    }
    return index;
  };

  // Get next track index considering shuffle
  const getNextIndex = () => {
    if (playlist.length === 0) {
      console.log('getNextIndex: playlist is empty, returning current index');
      return index;
    }
    if (shuffle && shuffledIndices.length > 0) {
      const currentShuffleIndex = shuffledIndices.findIndex(i => i === index);
      const nextIndex = shuffledIndices[(currentShuffleIndex + 1) % shuffledIndices.length];
      console.log('getNextIndex (shuffle):', { currentIndex: index, currentShuffleIndex, shuffledIndices, nextIndex });
      return nextIndex;
    }
    const nextIndex = (index + 1) % playlist.length;
    console.log('getNextIndex (normal):', { currentIndex: index, playlistLength: playlist.length, nextIndex });
    return nextIndex;
  };

  // Get previous track index considering shuffle
  const getPrevIndex = () => {
    if (playlist.length === 0) {
      console.log('getPrevIndex: playlist is empty, returning current index');
      return index;
    }
    if (shuffle && shuffledIndices.length > 0) {
      const currentShuffleIndex = shuffledIndices.findIndex(i => i === index);
      const prevIndex = shuffledIndices[(currentShuffleIndex - 1 + shuffledIndices.length) % shuffledIndices.length];
      console.log('getPrevIndex (shuffle):', { currentIndex: index, currentShuffleIndex, shuffledIndices, prevIndex });
      return prevIndex;
    }
    const prevIndex = (index - 1 + playlist.length) % playlist.length;
    console.log('getPrevIndex (normal):', { currentIndex: index, playlistLength: playlist.length, prevIndex });
    return prevIndex;
  };

  useEffect(() => {
    const onRefresh = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as { dir?: string } | undefined;
      rescan(detail?.dir);
    };
    window.addEventListener('refresh-tracks' as any, onRefresh);
    return () => { window.removeEventListener('refresh-tracks' as any, onRefresh); };
  }, []);

  useEffect(() => {
    const audio = audioRef.current!;
    audio.volume = volume;
    try { localStorage.setItem('mp.volume', String(volume)); } catch {}
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current!;
    audio.loop = loop;
  }, [loop]);

  // Keyboard shortcuts with strict debouncing
  useEffect(() => {
    if (!hotkeysEnabled) return;

    const keyStates = new Map<string, { lastTime: number; isPressed: boolean }>();
    const DEBOUNCE_TIME = 150; // 150ms debounce for better responsiveness
    const VOLUME_DEBOUNCE_TIME = 100; // Faster debounce for volume keys

    const handleKeyDown = (e: KeyboardEvent) => {
      const keyCode = e.code;
      const now = Date.now();
      
      // Get or create key state
      let keyState = keyStates.get(keyCode);
      if (!keyState) {
        keyState = { lastTime: 0, isPressed: false };
        keyStates.set(keyCode, keyState);
      }

      // Skip if key is already pressed
      if (keyState.isPressed) {
        return;
      }

      // Use different debounce times for different key types
      const debounceTime = (keyCode === 'ArrowUp' || keyCode === 'ArrowDown') 
        ? VOLUME_DEBOUNCE_TIME 
        : DEBOUNCE_TIME;

      // Skip if not enough time has passed
      if (now - keyState.lastTime < debounceTime) {
        return;
      }

      // Don't trigger shortcuts when typing in input fields
      if (e.target instanceof HTMLInputElement || 
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement ||
          e.target instanceof HTMLButtonElement ||
          e.target instanceof HTMLAnchorElement ||
          (e.target as HTMLElement)?.contentEditable === 'true') {
        return;
      }

      // Don't trigger if any modal is open
      if (document.body.classList.contains('show-welcome') ||
          document.body.classList.contains('show-help') ||
          document.body.classList.contains('show-choose')) {
        return;
      }

      // Update key state
      keyState.isPressed = true;
      keyState.lastTime = now;

      // Process the key
      switch (keyCode) {
        case 'Space':
          e.preventDefault();
          e.stopPropagation();
          togglePlay();
          break;
        case 'ArrowRight':
          e.preventDefault();
          e.stopPropagation();
          handleNext();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          e.stopPropagation();
          handlePrev();
          break;
        case 'ArrowUp':
          e.preventDefault();
          e.stopPropagation();
          setVolume(prev => Math.min(1, prev + 0.05));
          break;
        case 'ArrowDown':
          e.preventDefault();
          e.stopPropagation();
          setVolume(prev => Math.max(0, prev - 0.05));
          break;
        case 'KeyM':
          e.preventDefault();
          e.stopPropagation();
          setVolume(prev => prev > 0 ? 0 : 0.8);
          break;
        case 'KeyL':
          e.preventDefault();
          e.stopPropagation();
          setLoop(prev => !prev);
          break;
        case 'KeyS':
          e.preventDefault();
          e.stopPropagation();
          toggleShuffle();
          break;
        case 'KeyF':
          e.preventDefault();
          e.stopPropagation();
          handleOpenFiles();
          break;
        case 'KeyO':
          e.preventDefault();
          e.stopPropagation();
          document.body.classList.toggle('show-playlist');
          break;
        case 'F12':
          e.preventDefault();
          e.stopPropagation();
          // Open DevTools (this will work in Electron)
          if (window.electronAPI) {
            // In Electron, F12 is handled by the main process
            // This is just a fallback for web version
            console.log('DevTools shortcut pressed');
          }
          break;
      }

      // Reset key state after appropriate debounce time
      setTimeout(() => {
        const currentState = keyStates.get(keyCode);
        if (currentState) {
          currentState.isPressed = false;
        }
      }, debounceTime);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const keyState = keyStates.get(e.code);
      if (keyState) {
        keyState.isPressed = false;
      }
    };

    // Add event listeners
    document.addEventListener('keydown', handleKeyDown, { passive: false });
    document.addEventListener('keyup', handleKeyUp, { passive: true });
    
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, [hotkeysEnabled]);

  useEffect(() => {
    const audio = audioRef.current!;
    const onTime = () => setProgress(audio.currentTime);
    const onLoaded = () => setDuration(audio.duration || 0);
    const onEnded = () => {
      if (!loop) handleNext();
    };
    const onTimePersist = () => {
      try {
        const key = `mp.pos:${index}`;
        localStorage.setItem(key, String(audio.currentTime));
      } catch {}
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('timeupdate', onTimePersist);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('timeupdate', onTimePersist);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, [index, loop]);

  // on index change: ensure cover exists by probing if needed
  useEffect(() => {
    const fixCover = async () => {
      const p = playlist;
      const cur = p[index];
      if (!cur) return;
      // Try to load lyrics (.lrc) once
      if (!cur.lyrics && cur.filePath && window.electronAPI?.readLrc) {
        try {
          const lrc = await window.electronAPI.readLrc(cur.filePath);
          if (lrc) {
            const next = [...playlist];
            next[index] = { ...cur, lyrics: lrc };
            setPlaylist(next);
          }
        } catch {}
      }
      if (!cur.cover && (window.electronAPI?.probeCover)) {
        try {
          let filePath = cur.filePath;
          if (!filePath && cur.url?.startsWith('file://')) {
            try {
              const u = new URL(cur.url);
              // On Windows, pathname like /D:/path => strip leading '/'
              filePath = decodeURIComponent(u.pathname.replace(/^\//, ''));
            } catch {}
          }
          if (filePath) {
            const dataUrl = await window.electronAPI.probeCover(filePath);
            if (dataUrl) {
              const next = [...p];
              next[index] = { ...cur, cover: dataUrl };
              setPlaylist(next);
            }
          }
        } catch {}
      }
    };
    fixCover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  // Visualizer: tiny "beat" value for micro-vibration and glow
  useEffect(() => {
    const audioEl = audioRef.current!;
    const root = playerRef.current;
    if (!root) return;
    if (isPlaying) {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current!;
      if (!analyserRef.current) {
        analyserRef.current = ctx.createAnalyser();
        analyserRef.current.fftSize = 2048;
      }
      const analyser = analyserRef.current;
      // Create media source only once
      if (!mediaSrcRef.current) {
        try {
          mediaSrcRef.current = ctx.createMediaElementSource(audioEl);
          mediaSrcRef.current.connect(analyser);
          analyser.connect(ctx.destination);
        } catch {
          // ignore
        }
      }
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loopBeat = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length; // 0..255
        const beat = Math.min(1, avg / 180); // normalize
        root.style.setProperty('--beat', beat.toFixed(3));
        rafBeatRef.current = requestAnimationFrame(loopBeat);
      };
      rafBeatRef.current = requestAnimationFrame(loopBeat);
      return () => {
        if (rafBeatRef.current) cancelAnimationFrame(rafBeatRef.current);
        rafBeatRef.current = null;
      };
    } else {
      root.style.setProperty('--beat', '0');
      if (rafBeatRef.current) cancelAnimationFrame(rafBeatRef.current);
      rafBeatRef.current = null;
    }
  }, [isPlaying]);

  const current = playlist[index];

  useEffect(() => {
    // Auto-scan local folder in Electron for .mp3 files with covers
    const scan = async () => {
      if (!window.electronAPI?.scanAudio) return;
      try {
        const tracks = await window.electronAPI.scanAudio();
        if (Array.isArray(tracks) && tracks.length) {
          const mapped: Track[] = tracks.map(t => ({ title: t.title, artist: t.artist, url: t.fileUrl || `file://${t.file}`, cover: t.cover, duration: t.duration, filePath: t.file, year: t.year, gain: t.gain }));
          setPlaylist(mapped);
          // restore index and position if available
          let idx = 0;
          try { const s = localStorage.getItem('mp.index'); if (s) idx = Math.max(0, Math.min(mapped.length - 1, parseInt(s))); } catch {}
          setIndex(idx);
          setIsPlaying(false);
          setTimeout(() => {
            try {
              const key = `mp.pos:${idx}`;
              const pos = localStorage.getItem(key);
              if (pos) { const a = audioRef.current; if (a) a.currentTime = Math.min(a.duration || Infinity, parseFloat(pos)); }
            } catch {}
          }, 0);
        }
      } catch {}
    };
    scan();
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current!;
    try {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'running') {
        await audioCtxRef.current.resume();
      }
    } catch {}
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {}
  };

  const handleSeek = (value: number) => {
    const audio = audioRef.current!;
    audio.currentTime = value;
    setProgress(value);
    try { localStorage.setItem(`mp.pos:${index}`, String(value)); } catch {}
  };

  const handlePrev = () => {
    console.log('handlePrev called, current index:', index, 'playlist length:', playlist.length);
    if (playlist.length === 0) {
      console.log('Cannot switch tracks: playlist is empty');
      return;
    }
    setIndex(prev => {
      const next = getPrevIndex();
      console.log('Previous track index:', next);
      try { localStorage.setItem('mp.index', String(next)); } catch {}
      return next;
    });
    setTimeout(() => {
      console.log('Attempting to play previous track');
      audioRef.current?.play();
    }, 0);
  };

  const handleNext = () => {
    console.log('handleNext called, current index:', index, 'playlist length:', playlist.length);
    if (playlist.length === 0) {
      console.log('Cannot switch tracks: playlist is empty');
      return;
    }
    setIndex(prev => {
      if (queue.length > 0) {
        const [q, ...rest] = queue;
        setQueue(rest);
        console.log('Playing from queue, index:', q);
        try { localStorage.setItem('mp.index', String(q)); } catch {}
        return q;
      }
      const next = getNextIndex();
      console.log('Next track index:', next);
      try { localStorage.setItem('mp.index', String(next)); } catch {}
      return next;
    });
    setTimeout(() => {
      console.log('Attempting to play next track');
      audioRef.current?.play();
    }, 0);
  };

  const handleOpenFiles = async (files?: FileList | File[]) => {
    if (!files) {
      // Basic browser file input fallback
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'audio/*';
      input.multiple = true;
      input.onchange = async () => {
        const fileList = Array.from(input.files || []);
        if (!fileList.length) return;
        await processFiles(fileList);
      };
      input.click();
      return;
    }
    
    const fileList = Array.from(files);
    if (!fileList.length) return;
    await processFiles(fileList);
  };

  const processFiles = async (files: File[]) => {
      const newTracks: Track[] = [];
      for (const f of files) {
        let coverUrl: string | undefined;
        let title = f.name;
        let artist = '';
        let dur = 0;
        try {
          const meta = await parseBlob(f);
          title = meta.common.title || title;
          artist = meta.common.artist || '';
          const pic = meta.common.picture?.[0];
          if (pic) {
            const mime = pic.format || 'image/jpeg';
            coverUrl = URL.createObjectURL(new Blob([pic.data], { type: mime }));
          }
          // duration in seconds if available
          // @ts-ignore
          if (meta.format && typeof (meta.format.duration) === 'number') dur = meta.format.duration as number;
        } catch {}
        if (!artist || !title) {
          const ff = fillFromFilename(f.name);
          title = title || ff.title || title;
          artist = artist || ff.artist || artist;
        }
        newTracks.push({ title, artist, url: URL.createObjectURL(f), cover: coverUrl, duration: dur });
      }
      setPlaylist(prev => [...newTracks, ...prev]);
      setIndex(0);
      setTimeout(() => audioRef.current?.play(), 0);
  };

  const fmt = (t: number) => {
    if (!isFinite(t)) return '0:00';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Drag & Drop handlers
  const [isDragOver, setIsDragOver] = useState(false);

  const coverStyle = current?.cover ? ({ ['--cover' as any]: `url(${current.cover})` } as React.CSSProperties) : undefined;
  const playerClass = `player${current?.cover ? ' player--withcover' : ''}${isDragOver ? ' drag-over' : ''}`;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('audio/'));
    if (files.length > 0) {
      await handleOpenFiles(files);
    }
  };

  return (
    <div 
      className={playerClass} 
      style={coverStyle} 
      ref={playerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <audio ref={audioRef} src={current?.url} preload="metadata" crossOrigin="anonymous" />
      <div className="player__main">
        <div className={`player__meta ${current?.cover ? 'player__meta--withbg' : ''}`}>
          <div className="player__cover" style={current?.cover ? { backgroundImage: `url(${current.cover})` } : undefined} />
          <div className="player__titles">
            <div className="player__title">{current?.title || '—'}</div>
            <div className="player__artist">{current?.artist || '—'}</div>
          </div>
        </div>
        <div className="player__controls">
          <button className="ctl ctl--round" onClick={handlePrev} title={t('controls.prev')} aria-label={t('controls.prev')}>
            <img src="./arrow-big-left.svg" alt="prev" className="icon" />
          </button>
          <button className={`ctl ctl--primary ctl--play ${isPlaying ? 'is-active' : ''}`} onClick={togglePlay} title={isPlaying ? t('controls.pause') : t('controls.play')} aria-label={isPlaying ? t('controls.pause') : t('controls.play')}>
            <img src={isPlaying ? './pause.svg' : './play.svg'} alt={isPlaying ? 'pause' : 'play'} className="icon" />
          </button>
          <button className="ctl ctl--round" onClick={handleNext} title={t('controls.next')} aria-label={t('controls.next')}>
            <img src="./arrow-big-right.svg" alt="next" className="icon" />
          </button>
        </div>
      </div>
      
      <div className="player__seek">
        {/* Quick seek controls - moved to sides */}
        <button className="ctl ctl--small player__quick-seek-left" onClick={() => {
          const audio = audioRef.current;
          if (audio) {
            audio.currentTime = Math.max(0, audio.currentTime - 10);
          }
        }} title={t('seek.back10')} aria-label={t('seek.back10')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/>
          </svg>
          <span>10</span>
        </button>
        
        <Kitty className="kitty-onseek" />
        
        <button className="ctl ctl--small player__quick-seek-right" onClick={() => {
          const audio = audioRef.current;
          if (audio) {
            audio.currentTime = Math.min(audio.duration, audio.currentTime + 10);
          }
        }} title={t('seek.forward10')} aria-label={t('seek.forward10')}>
          <span>10</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 6v12l8.5-6L13 6zM4 18l8.5-6L4 6v12z"/>
          </svg>
        </button>
        
        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.01}
          value={Math.min(progress, duration || 0)}
          onChange={e => handleSeek(parseFloat(e.target.value))}
          ref={seekRef}
          style={{
            backgroundSize: `${duration > 0 ? (progress / duration) * 100 : 0}% 100%`
          } as React.CSSProperties}
        />
        <div className="time" title="Время">{fmt(progress)} / {fmt(duration)}</div>
      </div>
      {/* Lyrics removed */}
      <div className="player__bottom">
        <div className="vol-inline" title={`Громкость: ${Math.round(volume * 100)}%`}>
          <ElasticSlider
            defaultValue={Math.round(volume * 100)}
            startingValue={0}
            maxValue={100}
            isStepped
            stepSize={1}
            leftIcon={<img src="./volume-1.svg" alt="loud" className="icon" />}
            rightIcon={<img src="./volume-2.svg" alt="quiet" className="icon" />}
            onChange={useCallback((val: number) => setVolume(val / 100), [])}
          />
        </div>
        <div className="actions">
          <button className={`ctl ctl--round ${shuffle ? 'is-active' : ''}`} onClick={toggleShuffle} title={t('actions.shuffle')} aria-label={t('actions.shuffle')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/>
            </svg>
          </button>
          <button className={`ctl ctl--round ${loop ? 'is-active' : ''}`} onClick={() => setLoop(v => !v)} title={t('actions.loop')} aria-label={t('actions.loop')}>
            <img src="./repeat.svg" alt="loop" className="icon" />
          </button>
          <button className="ctl ctl--round" onClick={() => handleOpenFiles()} title={t('actions.openFiles')} aria-label={t('actions.openFiles')}>
            <img src="./folder.svg" alt="open" className="icon" />
          </button>
          <button className={`ctl ctl--round ${notificationsEnabled ? 'is-active' : ''}`} onClick={() => {
            const newValue = !notificationsEnabled;
            setNotificationsEnabled(newValue);
            try { localStorage.setItem('mp.notifications', String(newValue)); } catch {}
          }} title={t('actions.notifications')} aria-label={t('actions.notifications')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/>
            </svg>
          </button>
          <button className="ctl ctl--round" onClick={() => setShowSaveDialog(true)} title={t('actions.savePlaylist')} aria-label={t('actions.savePlaylist')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z"/>
            </svg>
          </button>
          <button className={`ctl ctl--round ${hotkeysEnabled ? 'is-active' : ''}`} onClick={() => {
            const newValue = !hotkeysEnabled;
            setHotkeysEnabled(newValue);
            try { localStorage.setItem('mp.hotkeysEnabled', String(newValue)); } catch {}
          }} title="Горячие клавиши" aria-label="Горячие клавиши">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/>
            </svg>
          </button>
          <button className="ctl ctl--round" onClick={() => {
            // Open DevTools - this will work in Electron
            if (window.electronAPI) {
              // In Electron, we can't directly open DevTools from renderer
              // The F12 key and menu option handle this
              console.log('DevTools button clicked - use F12 or View menu');
            } else {
              // For web version, open browser DevTools
              console.log('DevTools button clicked - use F12 in browser');
            }
          }} title={t('actions.devtools')} aria-label={t('actions.devtools')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0L19.2 12l-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/>
            </svg>
          </button>
        </div>
      </div>

      {createPortal(
      <div className="playlist">
        <div className="playlist__header">
          <div className="playlist__title">{t('playlist.title')}</div>
          <button
            className="playlist__close"
            aria-label={t('playlist.close')}
            title={t('playlist.close')}
            onClick={() => document.body.classList.remove('show-playlist')}
          >
            ✕
          </button>
          <input
            className="playlist__search"
            placeholder={t('playlist.search')}
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        
        <div className="playlist__list">
          {/* Saved Playlists Section moved inside scrollable list */}
          {Object.keys(savedPlaylists).length > 0 && (
            <div className="playlist__saved">
              <div className="playlist__saved-title">{t('playlist.saved')}</div>
              {Object.entries(savedPlaylists).map(([name, tracks]) => (
                <div key={name} className="playlist__saved-item">
                  <button 
                    className="playlist__saved-load"
                    onClick={() => loadPlaylist(name)}
                    title={`Загрузить "${name}" (${tracks.length} треков)`}
                  >
                    <span className="playlist__saved-name">{name}</span>
                    <span className="playlist__saved-count">{tracks.length}</span>
                  </button>
                  <button 
                    className="playlist__saved-delete"
                    onClick={() => {
                      if (confirm(`Удалить плейлист "${name}"?`)) {
                        deletePlaylist(name);
                      }
                    }}
                    title={t('playlist.savedDelete')}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="now">
            <div className="now__cover" style={current?.cover ? { backgroundImage: `url(${current.cover})` } : undefined} />
            <div>
              <div className="now__title">{current?.title || '—'}</div>
              {current?.artist ? <div className="now__artist">{current.artist}</div> : null}
              {current?.duration ? (
                <div className="now__dur">{Math.floor(current.duration / 60)}:{Math.floor(current.duration % 60).toString().padStart(2, '0')}</div>
              ) : null}
            </div>
          </div>

          {(() => {
            const items = playlist
              .map((t, i) => ({ t, i }))
              .filter(({ t }) => {
                const q = query.trim().toLowerCase();
                if (!q) return true;
                return (
                  (t.title || '').toLowerCase().includes(q) ||
                  (t.artist || '').toLowerCase().includes(q)
                );
              });

            const Row = ({ index: rowIdx, style }: { index: number; style: React.CSSProperties }) => {
              const { t, i } = items[rowIdx];
              return (
                <button
                  style={style}
                  className={`track ${i === index ? 'is-active' : ''}`}
                  onClick={() => { setIndex(i); setTimeout(() => audioRef.current?.play(), 0); }}
                  title={`${t.title}${t.artist ? ' — ' + t.artist : ''}`}
                >
                  <span
                    className={`track__thumb ${t.cover ? 'has-cover' : ''}`}
                    style={t.cover ? { backgroundImage: `url(${t.cover})` } : undefined}
                  >
                    <span className="track__num">{i + 1}</span>
                  </span>
                  <span className="track__meta">
                    <span className="track__title">{t.title}</span>
                    {t.artist ? <span className="track__artist">{t.artist}</span> : null}
                  </span>
                  <span className="track__info">
                    {t.duration ? (
                      <span className="track__dur">
                        {Math.floor(t.duration / 60)}:{Math.floor(t.duration % 60).toString().padStart(2, '0')}
                      </span>
                    ) : null}
                    {(() => {
                      const trackKey = `${t.title}-${t.artist}`;
                      const playCount = playStats[trackKey] || 0;
                      return playCount > 0 ? (
                        <span className="track__plays" title={`Прослушано ${playCount} раз`}>
                          ♥ {playCount}
                        </span>
                      ) : null;
                    })()}
                  </span>
                  <span
                    className="track__enqueue"
                    role="button"
                    aria-label="В очередь"
                    title="В очередь"
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      setQueue(q => [...q, i]); 
                      const track = playlist[i];
                      showPopup(`"${track.title}" добавлен в очередь!`, 'success');
                    }}
                  >
                    ➕
                  </span>
                  <span
                    className="track__del"
                    role="button"
                    aria-label="Удалить трек"
                    title="Удалить"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlaylist(prev => {
                        const next = prev.slice();
                        next.splice(i, 1);
                        return next;
                      });
                      setIndex(prevIdx => {
                        if (i < prevIdx) return Math.max(0, prevIdx - 1);
                        if (i === prevIdx) {
                          const newLen = playlist.length - 1;
                          const newIdx = Math.max(0, Math.min(prevIdx, newLen - 1));
                          setTimeout(() => {
                            const a = audioRef.current;
                            if (!a) return;
                            if (newLen <= 0) {
                              try { a.pause(); } catch {}
                            } else {
                              try { a.pause(); a.currentTime = 0; a.play(); } catch {}
                            }
                          }, 0);
                          return newIdx;
                        }
                        return prevIdx;
                      });
                    }}
                  >
                    ✕
                  </span>
                </button>
              );
            };

            return (
              <List height={520} width={'100%'} itemCount={items.length} itemSize={68}>
                {Row as any}
              </List>
            );
          })()}

          <div className="proud"><ShinyText text="Made with pride." speed={6} /></div>
        </div>
      </div>, document.body)}

      {/* Popup notifications */}
      {popup && (
        <div className={`popup popup--${popup.type}`}>
          <div className="popup__content">
            {popup.message}
          </div>
        </div>
      )}

      {/* Save Playlist Dialog */}
      {showSaveDialog && (
        <div className="save-dialog" onClick={() => setShowSaveDialog(false)}>
          <div className="save-dialog__content" onClick={e => e.stopPropagation()}>
            <div className="save-dialog__header">
              <h3>{t('dialog.savePlaylist')}</h3>
              <button 
                className="save-dialog__close" 
                onClick={() => setShowSaveDialog(false)}
                aria-label="Закрыть"
              >
                ✕
              </button>
            </div>
            <div className="save-dialog__body">
              <input
                type="text"
                value={playlistName}
                onChange={e => setPlaylistName(e.target.value)}
                placeholder={t('dialog.inputPlaceholder')}
                className="save-dialog__input"
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    handleSavePlaylist();
                  } else if (e.key === 'Escape') {
                    setShowSaveDialog(false);
                  }
                }}
              />
              
              {playlist.length > 0 && (
                <div className="save-dialog__tracks">
                  <div className="save-dialog__tracks-header">
                    <h4>{t('dialog.selectTracks')} ({selectedTracks.size} / {playlist.length})</h4>
                    <div className="save-dialog__tracks-actions">
                      <button 
                        className="ctl ctl--small" 
                        onClick={selectAllTracks}
                        disabled={selectedTracks.size === playlist.length}
                      >
                        {t('dialog.selectAll')}
                      </button>
                      <button 
                        className="ctl ctl--small" 
                        onClick={clearSelection}
                        disabled={selectedTracks.size === 0}
                      >
                        {t('dialog.clear')}
                      </button>
                    </div>
                  </div>
                  
                  <div className="save-dialog__tracks-list">
                    {playlist.map((track, index) => (
                      <div 
                        key={`${track.title}-${index}`}
                        className={`save-dialog__track ${selectedTracks.has(index) ? 'selected' : ''}`}
                        onClick={() => toggleTrackSelection(index)}
                      >
                        <input
                          type="checkbox"
                          checked={selectedTracks.has(index)}
                          onChange={() => toggleTrackSelection(index)}
                          className="save-dialog__checkbox"
                        />
                        <div className="save-dialog__track-info">
                          <div className="save-dialog__track-title">{track.title}</div>
                          {track.artist && (
                            <div className="save-dialog__track-artist">{track.artist}</div>
                          )}
                        </div>
                        {track.duration && (
                          <div className="save-dialog__track-duration">
                            {Math.floor(track.duration / 60)}:{Math.floor(track.duration % 60).toString().padStart(2, '0')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="save-dialog__footer">
              <button 
                className="ctl" 
                onClick={() => setShowSaveDialog(false)}
              >
                {t('dialog.cancel')}
              </button>
              <button 
                className="ctl ctl--primary" 
                onClick={handleSavePlaylist}
                disabled={!playlistName.trim() || selectedTracks.size === 0}
              >
                {t('dialog.save')} ({selectedTracks.size})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



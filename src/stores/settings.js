import { create } from 'zustand';
import { ytPlayer } from '../player/youtube';
import { useMusicStore } from './music';

const KEY = 'kv-settings';

export const DEFAULT_SETTINGS = {
  audioQuality: 'auto', // 'auto' | 'high' | 'medium' | 'low'
  lyricsStyle: 'expressive', // 'expressive' | 'classic' | 'minimal'
  lyricsSize: 'md', // 'sm' | 'md' | 'lg'
  lyricsAlign: 'left', // 'left' | 'center'
  defaultPlayerMode: 'music', // 'music' | 'video'
  autoplay: true,
  ambientBackdrop: true,
};

const read = () => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
};

const write = (next) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or disabled */
  }
};

export const YT_QUALITY_MAP = {
  auto: 'default',
  high: 'hd720',
  medium: 'medium',
  low: 'small',
};

export const useSettingsStore = create((set, get) => ({
  ...read(),

  setSetting: (key, value) => {
    if (!(key in DEFAULT_SETTINGS)) return;
    set({ [key]: value });
    if (key === 'audioQuality') ytPlayer.setQuality(YT_QUALITY_MAP[value] || 'default');
    if (key === 'autoplay') useMusicStore.setState({ autoplay: !!value });
    const s = get();
    write({
      audioQuality: s.audioQuality,
      lyricsStyle: s.lyricsStyle,
      lyricsSize: s.lyricsSize,
      lyricsAlign: s.lyricsAlign,
      defaultPlayerMode: s.defaultPlayerMode,
      autoplay: s.autoplay,
      ambientBackdrop: s.ambientBackdrop,
    });
  },

  resetSettings: () => {
    set({ ...DEFAULT_SETTINGS });
    ytPlayer.setQuality(YT_QUALITY_MAP[DEFAULT_SETTINGS.audioQuality]);
    useMusicStore.setState({ autoplay: DEFAULT_SETTINGS.autoplay });
    write({ ...DEFAULT_SETTINGS });
  },
}));

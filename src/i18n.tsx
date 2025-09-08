import React, { createContext, useContext } from 'react';

export type Lang = 'en' | 'ru';

type I18nContextType = {
  lang: Lang;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nContextType>({ lang: 'en', t: (k) => k });

const M: Record<Lang, Record<string, string>> = {
  en: {
    'settings.title': 'Settings',
    'settings.openHelp': 'Open help',
    'settings.refreshTracks': 'Refresh tracks',
    'settings.chooseFolder': 'Choose music folder',
    'settings.lang': 'Interface language',

    'playlist.title': 'Playlist',
    'playlist.close': 'Close',
    'playlist.search': 'Search...',
    'playlist.saved': 'Saved playlists',
    'playlist.savedDelete': 'Delete playlist',

    'track.queue': 'Queue',
    'track.delete': 'Delete',

    'controls.prev': 'Previous',
    'controls.play': 'Play',
    'controls.pause': 'Pause',
    'controls.next': 'Next',

    'dialog.savePlaylist': 'Save playlist',
    'dialog.cancel': 'Cancel',
    'dialog.save': 'Save',
    'dialog.inputPlaceholder': 'Enter playlist name',
    'dialog.selectTracks': 'Select tracks for playlist',
    'dialog.selectAll': 'Select all',
    'dialog.clear': 'Clear',

    'seek.back10': 'Back 10s',
    'seek.forward10': 'Forward 10s',
    'actions.shuffle': 'Shuffle',
    'actions.loop': 'Repeat',
    'actions.openFiles': 'Open files',
    'actions.notifications': 'Notifications',
    'actions.savePlaylist': 'Save playlist',
    'actions.hotkeys': 'Hotkeys',
    'actions.devtools': 'Open DevTools (F12)',
    'track.plays': 'Plays',
  },
  ru: {
    'settings.title': 'Настройки',
    'settings.openHelp': 'Открыть помощь',
    'settings.refreshTracks': 'Обновить треки',
    'settings.chooseFolder': 'Выбрать папку музыки',
    'settings.lang': 'Язык интерфейса',

    'playlist.title': 'Плейлист',
    'playlist.close': 'Закрыть',
    'playlist.search': 'Поиск...',
    'playlist.saved': 'Сохраненные плейлисты',
    'playlist.savedDelete': 'Удалить плейлист',

    'track.queue': 'В очередь',
    'track.delete': 'Удалить',

    'controls.prev': 'Назад',
    'controls.play': 'Воспроизвести',
    'controls.pause': 'Пауза',
    'controls.next': 'Вперёд',

    'dialog.savePlaylist': 'Сохранить плейлист',
    'dialog.cancel': 'Отмена',
    'dialog.save': 'Сохранить',
    'dialog.inputPlaceholder': 'Введите название плейлиста',
    'dialog.selectTracks': 'Выберите треки для плейлиста',
    'dialog.selectAll': 'Выбрать все',
    'dialog.clear': 'Очистить',

    'seek.back10': 'Назад на 10 сек',
    'seek.forward10': 'Вперёд на 10 сек',
    'actions.shuffle': 'Случайный порядок',
    'actions.loop': 'Повтор',
    'actions.openFiles': 'Открыть файлы',
    'actions.notifications': 'Уведомления',
    'actions.savePlaylist': 'Сохранить плейлист',
    'actions.hotkeys': 'Горячие клавиши',
    'actions.devtools': 'Открыть DevTools (F12)',
    'track.plays': 'Прослушано',
  }
};

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const t = (key: string) => (M[lang] && M[lang][key]) || key;
  return <I18nContext.Provider value={{ lang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() { return useContext(I18nContext); }



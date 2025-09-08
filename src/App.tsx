import React, { useEffect, useState } from 'react';
import { I18nProvider } from './i18n';
import LiquidEther from './components/LiquidEther';
import DarkVeil from './components/DarkVeil';
import PixelBlast from './components/PixelBlast';
import Player from './components/Player';
import TextType from './components/TextType';
 

export default function App() {
  const [bgMode, setBgMode] = useState<'liquid' | 'darkveil' | 'pixelblast'>('liquid');
  const [lang, setLang] = useState<'en' | 'ru'>('en');
  useEffect(() => {
    const el = document.getElementById('app-clock');
    const fmt = () => {
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      if (el) el.textContent = `${hh}:${mm}:${ss}`;
    };
    fmt();
    const id = setInterval(fmt, 1000);
    document.body.classList.add('show-welcome');
    const hideId = setTimeout(() => document.body.classList.remove('show-welcome'), 10000);
    try {
      const storedBg = localStorage.getItem('mp.bg');
      if (storedBg === 'darkveil' || storedBg === 'liquid' || storedBg === 'pixelblast') setBgMode(storedBg as any);
      const storedLang = localStorage.getItem('mp.lang');
      const nextLang = (storedLang === 'ru' || storedLang === 'en') ? storedLang : 'en';
      setLang(nextLang as 'en' | 'ru');
      document.documentElement.setAttribute('lang', nextLang);
    } catch {}
    return () => { clearInterval(id); clearTimeout(hideId); };
  }, []);

  return (
    <I18nProvider lang={lang}>
    <div className="desktop">
      {/* Window Controls */}
      <div className="window-controls">
        <button
          className="window-control window-control--minimize"
          title="Свернуть"
          aria-label="Свернуть"
          onClick={() => {
            if (window.electronAPI?.minimizeWindow) {
              window.electronAPI.minimizeWindow();
            }
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <rect x="2" y="5" width="8" height="1" />
          </svg>
        </button>
        <button
          className="window-control window-control--maximize"
          title="Развернуть"
          aria-label="Развернуть"
          onClick={() => {
            if (window.electronAPI?.maximizeWindow) {
              window.electronAPI.maximizeWindow();
            }
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <rect x="2" y="2" width="8" height="8" stroke="currentColor" strokeWidth="1" fill="none" />
          </svg>
        </button>
        <button
          className="window-control window-control--close"
          title="Закрыть"
          aria-label="Закрыть"
          onClick={() => {
            if (window.electronAPI?.closeWindow) {
              window.electronAPI.closeWindow();
            }
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>
        </button>
      </div>

      <button
        className="global-settingsbtn"
        title="Настройки"
        aria-label="Настройки"
        onClick={() => document.body.classList.toggle('show-settings')}
      >
        <img src="./sliders-horizontal.svg" alt="settings" className="icon" />
      </button>
      <button
        className="global-themebtn"
        title="Сменить тему"
        aria-label="Сменить тему"
        onClick={() => document.body.classList.toggle('show-theme')}
      >
        <img src="./palette.svg" alt="theme" className="icon" />
      </button>
      <button
        className="global-playlistbtn"
        title="Плейлист"
        aria-label="Плейлист"
        onClick={() => document.body.classList.toggle('show-playlist')}
      >
        <img src="./List-music.svg" alt="playlist" className="icon" />
      </button>
      <div className="bg">
        <div className={`bg-layer ${bgMode==='liquid' ? 'is-shown' : ''}`}>
          <LiquidEther style={{ width: '100%', height: '100%' }} />
        </div>
        <div className={`bg-layer ${bgMode==='darkveil' ? 'is-shown' : ''}`}>
          <DarkVeil />
        </div>
        <div className={`bg-layer ${bgMode==='pixelblast' ? 'is-shown' : ''}`}>
          <PixelBlast />
        </div>
      </div>
      <div className="clock" id="app-clock"></div>
      <div className="welcome" onAnimationEnd={() => document.body.classList.remove('show-welcome')}>
        <div className="welcome-card">
          <TextType
            className="welcome-typer"
            text={["Welcome to LiquidPlayer","Thanks to reactbits.dev for some elements in LiquidPlayer","Drop your music in Windows Music","Or add files via the folder button"]}
            typingSpeed={50}
            deletingSpeed={30}
            pauseDuration={3000}
            textColors={["#cfd3ff","#ff9ffc","#7a5cff"]}
          />
        </div>
      </div>
      <Player />
      {/* Theme panel */}
      <div className="theme-panel" onClick={() => document.body.classList.remove('show-theme')}>
        <div className="theme-card" onClick={e => e.stopPropagation()}>
          <div className="theme-head">
            <div className="theme-title">Фон и тема</div>
            <button className="theme-close" aria-label="Закрыть" onClick={() => document.body.classList.remove('show-theme')}>✕</button>
          </div>
          <div className="theme-content">
            <div className="theme-section">
              <div className="theme-subtitle">Фон</div>
              <div className="theme-grid">
                <button className={`ctl ${bgMode==='liquid' ? 'is-active' : ''}`} onClick={() => {
                  setBgMode('liquid');
                  try { localStorage.setItem('mp.bg', 'liquid'); } catch {}
                }}>Liquid Ether</button>
                <button className={`ctl ${bgMode==='darkveil' ? 'is-active' : ''}`} onClick={() => {
                  setBgMode('darkveil');
                  try { localStorage.setItem('mp.bg', 'darkveil'); } catch {}
                }}>Dark Veil</button>
                <button className={`ctl ${bgMode==='pixelblast' ? 'is-active' : ''}`} onClick={() => {
                  setBgMode('pixelblast');
                  try { localStorage.setItem('mp.bg', 'pixelblast'); } catch {}
                }}>Pixel Blast</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Settings panel */}
      <div className="settings-panel" onClick={() => document.body.classList.remove('show-settings')}>
        <div className="settings-card" onClick={e => e.stopPropagation()}>
          <div className="settings-head">
            <div className="settings-title">{lang==='ru' ? 'Настройки' : 'Settings'}</div>
            <button className="settings-close" aria-label="Закрыть" onClick={() => document.body.classList.remove('show-settings')}>✕</button>
          </div>
          <div className="settings-content">
            <div>
              <div id="lang-toggle-label" className="lang-toggle__label">{lang==='ru' ? 'Язык интерфейса' : 'Interface language'}</div>
              <div className={`lang-toggle__pill ${lang==='ru' ? 'is-ru' : 'is-en'}`} role="group" aria-labelledby="lang-toggle-label" aria-live="polite">
                <button
                  type="button"
                  className={`lang-toggle__btn ${lang==='en' ? 'is-active' : ''}`}
                  aria-pressed={lang==='en'}
                  onClick={() => {
                    if (lang !== 'en') {
                      setLang('en');
                      document.documentElement.setAttribute('lang', 'en');
                      try { localStorage.setItem('mp.lang', 'en'); } catch {}
                    }
                  }}
                >EN</button>
                <button
                  type="button"
                  className={`lang-toggle__btn ${lang==='ru' ? 'is-active' : ''}`}
                  aria-pressed={lang==='ru'}
                  onClick={() => {
                    if (lang !== 'ru') {
                      setLang('ru');
                      document.documentElement.setAttribute('lang', 'ru');
                      try { localStorage.setItem('mp.lang', 'ru'); } catch {}
                    }
                  }}
                >RU</button>
                <span className="lang-toggle__thumb" aria-hidden="true" />
              </div>
            </div>
            <button className="ctl" onClick={() => { document.body.classList.add('show-help'); document.body.classList.remove('show-settings'); }}>{lang==='ru' ? 'Открыть помощь' : 'Open help'}</button>
            <button className="ctl" onClick={() => { window.dispatchEvent(new CustomEvent('refresh-tracks')); document.body.classList.remove('show-settings'); }}>{lang==='ru' ? 'Обновить треки' : 'Refresh tracks'}</button>
            <button className="ctl" onClick={() => { document.body.classList.add('show-choose'); document.body.classList.remove('show-settings'); }}>{lang==='ru' ? 'Выбрать папку музыки' : 'Choose music folder'}</button>
          </div>
        </div>
      </div>
      <div className="choose-panel" onClick={() => document.body.classList.remove('show-choose')}>
        <div className="choose-card" onClick={e => e.stopPropagation()}>
          <div className="choose-head">
            <div className="choose-title">{lang==='ru' ? 'Путь к папке музыки' : 'Music folder path'}</div>
            <button className="choose-close" aria-label={lang==='ru' ? 'Закрыть' : 'Close'} onClick={() => document.body.classList.remove('show-choose')}>✕</button>
          </div>
          <div className="choose-content">
            <div className="choose-note">
              {lang==='ru' 
                ? 'Укажи папку с .mp3 — мы просканируем её, подтянем данные и обложки.'
                : 'Point to your .mp3 folder — we will scan it and fetch tags/covers.'}
            </div>
            <div className="choose-row">
              <input id="music-dir-input" className="choose-input" placeholder={lang==='ru' ? 'Например: C:\\Users\\Имя\\Music' : 'For example: C:\\Users\\Name\\Music'} />
              <button className="ctl ctl--round" title={lang==='ru' ? 'Обзор' : 'Browse'} aria-label={lang==='ru' ? 'Обзор' : 'Browse'} onClick={async () => {
                // @ts-ignore
                const p = await window.electronAPI?.chooseMusicDir?.();
                const el = document.getElementById('music-dir-input') as HTMLInputElement | null;
                if (p && el) el.value = p;
              }}>
                <img src="./folder.svg" alt="browse" className="icon" />
              </button>
            </div>
            <div className="choose-hint">
              {lang==='ru' 
                ? 'Совет: лучше хранить треки в системной папке «Музыка».'
                : 'Tip: it’s best to keep tracks in the Windows “Music” folder.'}
            </div>
            <div className="choose-actions">
              <button className="ctl" onClick={() => {
                const el = document.getElementById('music-dir-input') as HTMLInputElement | null;
                const dir = el?.value?.trim();
                if (dir) {
                  window.dispatchEvent(new CustomEvent('refresh-tracks', { detail: { dir } }));
                  document.body.classList.remove('show-choose');
                }
              }}>{lang==='ru' ? 'Применить' : 'Apply'}</button>
              <button className="ctl" onClick={async () => {
                // быстрый выбор через диалог
                // @ts-ignore
                const p = await window.electronAPI?.chooseMusicDir?.();
                if (p) {
                  window.dispatchEvent(new CustomEvent('refresh-tracks', { detail: { dir: p } }));
                  document.body.classList.remove('show-choose');
                }
              }}>{lang==='ru' ? 'Обзор и применить' : 'Browse and apply'}</button>
            </div>
          </div>
        </div>
      </div>
      <div className="help-panel" onClick={() => document.body.classList.remove('show-help')}>
        <div className="help-card" onClick={e => e.stopPropagation()}>
          <div className="help-head">
            <div className="help-title">{lang==='ru' ? 'Как добавить музыку' : 'How to add music'}</div>
            <button className="help-close" aria-label={lang==='ru' ? 'Закрыть' : 'Close'} onClick={() => document.body.classList.remove('show-help')}>✕</button>
          </div>
          <div className="help-content">
            <ol className="help-steps">
              <li>
                <span className="step-icon" aria-hidden="true">🎧</span>
                <span className="step-text">{lang==='ru' ? 'Через кнопку "+" (папка) в плеере — выбрать файлы .mp3.' : 'Use the “+” (folder) button in the player to pick .mp3 files.'}</span>
              </li>
              <li>
                <span className="step-icon" aria-hidden="true">📁</span>
                <span className="step-text">{lang==='ru' ? 'Или положить .mp3 в системную папку «Музыка» Windows. При старте приложение подхватит треки автоматически.' : 'Or put .mp3 files into the Windows Music folder. The app will auto-detect them on start.'}</span>
              </li>
            </ol>
            <div className="help-note">
              {lang==='ru' 
                ? 'Для обложек лучше, когда они встроены в ID3. Если нет — покажем системную иконку.'
                : 'Covers work best when embedded in ID3. Otherwise a system icon is shown.'}
            </div>
          </div>
        </div>
      </div>
    </div>
    </I18nProvider>
  );
}



import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  if (deferred) {
    return (
      <button
        type="button"
        onClick={async () => {
          await deferred.prompt();
          const { outcome } = await deferred.userChoice;
          if (outcome === 'accepted') setIsInstalled(true);
          setDeferred(null);
        }}
        className="px-2.5 py-1.5 rounded-[3px] bg-[#20242c] border border-[#343945] text-[11px] text-[#dce1ea] hover:bg-[#2a2f3a] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
      >
        <Download size={12} /> Instalar
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="px-2.5 py-1.5 rounded-[3px] bg-[#20242c] border border-[#343945] text-[11px] text-[#dce1ea] cursor-pointer whitespace-nowrap"
        >
          Instalar
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-xs rounded-[4px] bg-[#16181f] border border-[#2f3340] p-5 text-[12px] text-[#d6dbe5]">
              <h3 className="xd-section-label text-[14px] text-white">Instalar en iPhone / iPad</h3>
              <p className="mt-2 leading-relaxed text-[#a8b0bf]">
                1. Pulsa el botón <strong>Compartir</strong> en Safari.<br />
                2. Selecciona <strong>Añadir a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 rounded-[3px] bg-[#262a34] text-white cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (online) return null;
  return (
    <div className="fixed bottom-3 left-3 z-50 px-3 py-1.5 rounded-[3px] bg-[#2b2012] border border-[#d68932] text-[11px] text-[#ffe1b8] xd-mono">
      Modo sin conexión · Motor local activo
    </div>
  );
};

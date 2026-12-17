'use client';

import { Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Locale } from '@/lib/i18n/locales';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const LOCALE_SPEECH_LANG: Record<Locale, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

interface VoiceInputButtonProps {
  locale: Locale;
  onTranscript: (text: string) => void;
}

export function VoiceInputButton({ locale, onTranscript }: VoiceInputButtonProps) {
  const t = useTranslations('report');
  const [supported, setSupported] = useState<boolean>(true);
  const [listening, setListening] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) {
      setSupported(false);
    }
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  function toggleVoice() {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!Ctor) {
      setSupported(false);
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      setStatusMessage('');
      return;
    }

    const recognition = new Ctor();
    recognition.lang = LOCALE_SPEECH_LANG[locale];
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const first = event.results[0]?.[0]?.transcript;
      if (first) {
        onTranscript(first);
      }
      setListening(false);
      setStatusMessage('');
    };

    recognition.onerror = () => {
      setListening(false);
      setStatusMessage(t('voiceError'));
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    setStatusMessage(t('voiceListening'));
    recognition.start();
  }

  if (!supported) {
    return (
      <p
        role="status"
        className="rounded-md border border-line bg-subtle px-4 py-3 text-sm text-muted"
      >
        {t('voiceUnsupported')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={toggleVoice}
        aria-pressed={listening}
        className={`ds-focus inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-md border px-5 py-3 text-base font-medium transition-colors duration-150 ${
          listening
            ? 'border-accent bg-accent text-white shadow-sm'
            : 'border-brand bg-brand-soft text-brand hover:bg-brand hover:text-brand-ink'
        }`}
      >
        {listening ? (
          <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
        ) : (
          <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
        <span>{listening ? t('voiceStop') : t('voiceStart')}</span>
      </button>
      {statusMessage ? (
        <p aria-live="polite" className="text-sm font-medium text-muted">
          {statusMessage}
        </p>
      ) : null}
    </div>
  );
}

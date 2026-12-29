import type { SupportedLanguage } from './types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export function getSpeechLocale(lang: SupportedLanguage): string {
  switch (lang) {
    case 'fr':
      return 'fr-FR';
    case 'pt':
      return 'pt-PT';
    case 'sw':
      return 'sw-KE';
    case 'zu':
      return 'zu-ZA';
    case 'xh':
      return 'xh-ZA';
    default:
      return 'en-US';
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.speechSynthesis !== 'undefined';
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onBoundary?: () => void;
  onEnd?: () => void;
}

export function speakText(
  text: string,
  lang: SupportedLanguage = 'en',
  callbacks?: SpeakCallbacks,
): void {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*#_`]/g, '').trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = getSpeechLocale(lang);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onboundary = () => callbacks?.onBoundary?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    callbacks?.onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function startVoiceCapture(
  lang: SupportedLanguage,
  callbacks: {
    onTranscript: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  },
): () => void {
  if (!isSpeechRecognitionSupported()) {
    callbacks.onError(
      'Voice recognition is not supported in this browser. Try Chrome, Edge, or Safari.',
    );
    callbacks.onEnd();
    return () => {};
  }

  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition!;
  const recognition = new Ctor();
  recognition.lang = getSpeechLocale(lang);
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    const first = event.results?.[0]?.[0]?.transcript || '';
    const cleaned = first.trim();
    if (cleaned) {
      callbacks.onTranscript(cleaned);
    } else {
      callbacks.onError('No speech detected. Please try speaking again.');
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      callbacks.onError('Microphone access was blocked. Allow microphone permission to use voice banking.');
    } else if (event.error === 'no-speech') {
      callbacks.onError('No speech heard. Tap the mic and speak clearly.');
    } else {
      callbacks.onError('Voice capture could not finish. Please try again.');
    }
  };

  recognition.onend = () => {
    callbacks.onEnd();
  };

  try {
    recognition.start();
  } catch {
    callbacks.onError('Could not start microphone listening.');
    callbacks.onEnd();
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      // ignore
    }
  };
}

export type ParsedVoiceIntent =
  | { kind: 'read_balance' }
  | { kind: 'navigate'; section: 'dashboard' | 'scan' | 'receive' | 'cards' | 'bank_details' | 'merchant' | 'chats' | 'transactions' | 'vault' | 'accounts' | 'notifications' | 'settings' | 'harmzy'; spoken: string; harmzyTab?: 'chat' | 'sign_language' | 'insights' | 'alerts' | 'locate' | 'support' }
  | { kind: 'ask_harmzy'; prompt: string };

export function parseVoiceCommand(raw: string): ParsedVoiceIntent {
  const q = raw.toLowerCase().trim();
  if (!q) return { kind: 'ask_harmzy', prompt: raw };

  if (/\b(my balance|check balance|how much money|read balance|available balance)\b/.test(q)) {
    return { kind: 'read_balance' };
  }
  if (/\b(sign language|deaf mode|sign studio|interpreter|fingerspell)\b/.test(q)) {
    return {
      kind: 'navigate',
      section: 'harmzy',
      harmzyTab: 'sign_language',
      spoken: 'Opening the Deaf-accessible Sign Language Studio.',
    };
  }
  if (/\b(missing payment|locate payment|lost payment|where is my payment|find payment)\b/.test(q)) {
    return {
      kind: 'navigate',
      section: 'harmzy',
      harmzyTab: 'locate',
      spoken: 'Opening the missing payment locator.',
    };
  }
  if (/\b(suspicious|fraud|alert|alerts|risk)\b/.test(q)) {
    return {
      kind: 'navigate',
      section: 'harmzy',
      harmzyTab: 'alerts',
      spoken: 'Opening suspicious transaction alerts.',
    };
  }
  if (/\b(budget|spending|analysis|education|learn)\b/.test(q)) {
    return {
      kind: 'navigate',
      section: 'harmzy',
      harmzyTab: 'insights',
      spoken: 'Opening spending analysis and monthly budget recommendations.',
    };
  }
  if (/\b(support|help center|customer service)\b/.test(q)) {
    return {
      kind: 'navigate',
      section: 'harmzy',
      harmzyTab: 'support',
      spoken: 'Opening customer support and financial education.',
    };
  }
  if (/\b(scan qr|scan to pay|send money|pay someone|open scanner)\b/.test(q)) {
    return { kind: 'navigate', section: 'scan', spoken: 'Opening Scan to Pay. Remember to confirm any payment with your Vault PIN or biometrics.' };
  }
  if (/\b(receive money|generate qr|my qr code|create qr)\b/.test(q)) {
    return { kind: 'navigate', section: 'receive', spoken: 'Opening Receive Money QR generator.' };
  }
  if (/\b(bank card|my card|open card)\b/.test(q)) {
    return { kind: 'navigate', section: 'cards', spoken: 'Opening Bank Card studio.' };
  }
  if (/\b(bank details|payment method|settlement account)\b/.test(q)) {
    return { kind: 'navigate', section: 'bank_details', spoken: 'Opening Full Bank Details.' };
  }
  if (/\b(merchant|integration|api key|live access)\b/.test(q)) {
    return { kind: 'navigate', section: 'merchant', spoken: 'Opening Merchant Setup.' };
  }
  if (/\b(vault chat|chats|messages|who scanned)\b/.test(q)) {
    return { kind: 'navigate', section: 'chats', spoken: 'Opening Vault Chats and incoming QR scan alerts.' };
  }
  if (/\b(open vault|lock vault|banking vault|security)\b/.test(q)) {
    return { kind: 'navigate', section: 'vault', spoken: 'Opening Banking Vault.' };
  }
  if (/\b(history|transactions|receipts)\b/.test(q)) {
    return { kind: 'navigate', section: 'transactions', spoken: 'Opening transaction history.' };
  }
  if (/\b(notifications|inbox)\b/.test(q)) {
    return { kind: 'navigate', section: 'notifications', spoken: 'Opening notifications.' };
  }
  if (/\b(settings|language)\b/.test(q)) {
    return { kind: 'navigate', section: 'settings', spoken: 'Opening settings.' };
  }
  if (/\b(dashboard|go home|home screen)\b/.test(q)) {
    return { kind: 'navigate', section: 'dashboard', spoken: 'Returning to your QR Banking dashboard.' };
  }

  return { kind: 'ask_harmzy', prompt: raw };
}

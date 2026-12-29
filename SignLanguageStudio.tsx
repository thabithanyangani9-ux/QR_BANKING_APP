import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Hand,
  Sparkles,
  AlertTriangle,
  Type,
  Eye,
} from 'lucide-react';
import { apiRequest } from '../api';
import {
  getFingerspellPose,
  getSignById,
  SIGN_DICTIONARY,
  SIGN_LANGUAGE_OPTIONS,
  type SignDefinition,
  type SignLanguageCode,
} from '../signLanguage';
import { HarmzyAvatar } from './HarmzyAvatar';

interface SignLanguageStudioProps {
  lastAssistantMessage?: string;
  initialTextToSign?: string | null;
  onInitialTextConsumed?: () => void;
}

interface GlossStepResponse {
  signId: string;
  gloss: string;
  meaning: string;
  facialCue: string;
}

interface GlossTranslation {
  glossLine: string;
  grammarNote: string;
  steps: GlossStepResponse[];
}

export function SignLanguageStudio({
  lastAssistantMessage,
  initialTextToSign,
  onInitialTextConsumed,
}: SignLanguageStudioProps) {
  const [signLang, setSignLang] = useState<SignLanguageCode>('ZSL');
  const [mode, setMode] = useState<'sequence' | 'fingerspell'>('sequence');
  const [textInput, setTextInput] = useState(
    lastAssistantMessage || 'Welcome to HM QR Banking. Scan QR code, verify identity, keep Vault safe.',
  );
  const [spellInput, setSpellInput] = useState('HM QRB');

  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState('');
  const [glossLine, setGlossLine] = useState('WELCOME · SIGN-IN · QR-CODE · VERIFY · VAULT · SAFE');
  const [grammarNote, setGrammarNote] = useState(
    SIGN_LANGUAGE_OPTIONS[0].grammarNote,
  );

  const [sequence, setSequence] = useState<SignDefinition[]>(() => [
    getSignById('WELCOME')!,
    getSignById('SIGN_IN')!,
    getSignById('QR_CODE')!,
    getSignById('VERIFY')!,
    getSignById('VAULT')!,
    getSignById('SAFE')!,
  ]);

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.6 | 1 | 1.4>(1);
  const [dictFilter, setDictFilter] = useState<'all' | SignDefinition['category']>('all');

  const selectedLangInfo = useMemo(
    () => SIGN_LANGUAGE_OPTIONS.find((l) => l.code === signLang) || SIGN_LANGUAGE_OPTIONS[0],
    [signLang],
  );

  // Build active sequence based on mode (Gloss sequence vs Fingerspelling)
  const activeSequence = useMemo(() => {
    if (mode === 'fingerspell') {
      const cleaned = spellInput.trim().slice(0, 32) || 'QRB';
      return cleaned.split('').map((ch, idx) => getFingerspellPose(ch, idx));
    }
    return sequence.length > 0 ? sequence : [getSignById('HELLO')!];
  }, [mode, spellInput, sequence]);

  const safeIndex = Math.min(index, Math.max(0, activeSequence.length - 1));
  const currentSign = activeSequence[safeIndex];
  const fingerspellChar =
    mode === 'fingerspell' && currentSign.gloss !== 'PAUSE' ? currentSign.gloss : null;

  // Auto-advance playback
  useEffect(() => {
    if (!playing || activeSequence.length <= 1) return undefined;
    const baseMs = mode === 'fingerspell' ? 1150 : 2400;
    const delay = Math.round(baseMs / speed);
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % activeSequence.length);
    }, delay);
    return () => window.clearInterval(timer);
  }, [playing, activeSequence.length, mode, speed]);

  const handleTranslateGloss = async (sourceText: string) => {
    const clean = sourceText.trim();
    if (!clean) {
      setError('Enter a message to translate into Sign Language Gloss.');
      return;
    }
    setError('');
    setTranslating(true);
    setMode('sequence');
    try {
      const res = await apiRequest<{
        signLanguage: SignLanguageCode;
        translation: GlossTranslation;
      }>('/api/harmzy/sign-gloss', {
        method: 'POST',
        body: JSON.stringify({
          text: clean,
          signLanguage: signLang,
        }),
      });

      const mapped: SignDefinition[] = res.translation.steps
        .map((step) => {
          const base = getSignById(step.signId);
          if (!base) return null;
          return {
            ...base,
            gloss: step.gloss || base.gloss,
            meaning: step.meaning || base.meaning,
            facialCue: step.facialCue || base.facialCue,
          };
        })
        .filter((s): s is SignDefinition => Boolean(s));

      if (mapped.length === 0) {
        setError('Translation returned no matching sign steps. Try a shorter banking sentence.');
        return;
      }

      setGlossLine(res.translation.glossLine);
      setGrammarNote(res.translation.grammarNote);
      setSequence(mapped);
      setIndex(0);
      setPlaying(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not translate message to Sign Language Gloss.',
      );
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (initialTextToSign && initialTextToSign.trim()) {
      const incoming = initialTextToSign;
      setTextInput(incoming);
      onInitialTextConsumed?.();
      void handleTranslateGloss(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTextToSign]);

  const handlePickDictionarySign = (sign: SignDefinition) => {
    setMode('sequence');
    setSequence([sign]);
    setGlossLine(sign.gloss);
    setGrammarNote(sign.facialCue);
    setIndex(0);
    setPlaying(false);
  };

  const filteredDict = useMemo(
    () =>
      dictFilter === 'all'
        ? SIGN_DICTIONARY
        : SIGN_DICTIONARY.filter((s) => s.category === dictFilter),
    [dictFilter],
  );

  return (
    <div className="p-6 space-y-6 flex-1 overflow-y-auto">
      {/* Header + Sign Language Dialect Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h4 className="text-base font-display font-semibold text-[#0F2744] flex items-center gap-2">
            <Hand className="w-4 h-4 text-blue-700" />
            Deaf-Accessible Sign Language Studio
          </h4>
          <p className="text-xs text-[#475569] mt-0.5">
            {selectedLangInfo.name} ({selectedLangInfo.region}) — {selectedLangInfo.grammarNote}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F7FB] border border-[#DCE5F0] rounded-lg shrink-0 w-fit">
          {SIGN_LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => {
                setSignLang(opt.code);
                setGrammarNote(opt.grammarNote);
              }}
              title={`${opt.name} (${opt.region})`}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                signLang === opt.code
                  ? 'bg-blue-700 text-white'
                  : 'text-[#475569] hover:text-[#0F2744]'
              }`}
            >
              {opt.code}
            </button>
          ))}
        </div>
      </div>

      {/* Main Live Stage: Animated Signer + High-Contrast Deaf Caption Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 flex flex-col justify-between gap-3 bg-[#F8FAFC] border border-[#DCE5F0] rounded-2xl p-4">
          <HarmzyAvatar
            variant="full"
            hideControls
            overridePose={currentSign}
            fingerspellChar={fingerspellChar}
          />

          {/* Playback Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                setIndex((prev) => (prev - 1 + activeSequence.length) % activeSequence.length)
              }
              className="p-2 bg-white border border-[#CBD8E8] rounded-lg text-[#0F2744] hover:bg-blue-50 cursor-pointer"
              aria-label="Previous sign"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % activeSequence.length)}
              className="p-2 bg-white border border-[#CBD8E8] rounded-lg text-[#0F2744] hover:bg-blue-50 cursor-pointer"
              aria-label="Next sign"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIndex(0);
                setPlaying(true);
              }}
              className="p-2 bg-white border border-[#CBD8E8] rounded-lg text-[#0F2744] hover:bg-blue-50 cursor-pointer"
              aria-label="Restart sequence"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Speed selector */}
          <div className="flex items-center justify-center gap-1.5 text-[11px]">
            <span className="text-[#64748B]">Speed:</span>
            {([0.6, 1, 1.4] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded-md font-medium border cursor-pointer ${
                  speed === s
                    ? 'bg-blue-50 border-blue-500 text-blue-800'
                    : 'bg-white border-[#DCE5F0] text-[#475569]'
                }`}
              >
                {s === 0.6 ? 'Slow' : s === 1 ? 'Normal' : 'Fast'}
              </button>
            ))}
          </div>
        </div>

        {/* High-Contrast Caption & Grammar Panel */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="bg-[#0F2744] text-white rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs text-blue-200">
              <span className="font-semibold tracking-wide">
                {signLang} · {mode === 'fingerspell' ? 'FINGERSPELLING' : 'LIVE SIGN GLOSS'}
              </span>
              <span className="font-mono tabular-nums">
                Step {safeIndex + 1} / {activeSequence.length}
              </span>
            </div>

            <p className="text-3xl font-display font-bold tracking-wide">
              {currentSign.gloss}
            </p>
            <p className="text-sm text-blue-100 leading-relaxed">
              {currentSign.meaning}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
              <div>
                <p className="text-blue-200 font-medium">Handshape &amp; Movement</p>
                <p className="text-white mt-0.5 leading-snug">
                  {currentSign.handshape}. {currentSign.movement}.
                </p>
              </div>
              <div>
                <p className="text-blue-200 font-medium flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  Facial Grammar (NMN)
                </p>
                <p className="text-white mt-0.5 leading-snug">
                  {currentSign.facialCue}
                </p>
              </div>
            </div>
          </div>

          {/* Gloss Sequence Strip */}
          {mode === 'sequence' && (
            <div className="bg-[#F4F7FB] border border-[#DCE5F0] rounded-xl p-3.5 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Gloss Order ({signLang}): <span className="text-[#0F2744] font-mono">{glossLine}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeSequence.map((s, idx) => (
                  <button
                    key={`${s.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      setIndex(idx);
                      setPlaying(false);
                    }}
                    className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border cursor-pointer transition-colors ${
                      idx === safeIndex
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-[#CBD8E8] text-[#0F2744] hover:bg-blue-50'
                    }`}
                  >
                    {s.gloss}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#64748B]">{grammarNote}</p>
            </div>
          )}

          {/* Mode Tabs: AI Gloss Translator & Fingerspelling */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-[#DCE5F0] bg-white space-y-2.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                AI Sign Language Translator ({signLang})
              </p>
              <textarea
                rows={2}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type any banking message to sign…"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs text-[#0F172A] resize-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={translating}
                  onClick={() => void handleTranslateGloss(textInput)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {translating ? 'Translating…' : 'Translate & Sign'}
                </button>
                {lastAssistantMessage && (
                  <button
                    type="button"
                    disabled={translating}
                    onClick={() => {
                      setTextInput(lastAssistantMessage);
                      void handleTranslateGloss(lastAssistantMessage);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-[#0F2744] bg-[#F4F7FB] hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
                  >
                    Sign Last Reply
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#DCE5F0] bg-white space-y-2.5">
              <p className="text-xs font-semibold text-[#0F2744] flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-blue-700" />
                Fingerspell Name or Reference
              </p>
              <input
                type="text"
                maxLength={32}
                value={spellInput}
                onChange={(e) => setSpellInput(e.target.value)}
                placeholder="e.g. HARMONY or QRB-102"
                className="w-full bg-[#F4F7FB] border border-[#CBD8E8] rounded-lg px-3 py-2 text-xs font-mono text-[#0F172A]"
              />
              <button
                type="button"
                onClick={() => {
                  setMode('fingerspell');
                  setIndex(0);
                  setPlaying(true);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                  mode === 'fingerspell'
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-[#F4F7FB] border-[#CBD8E8] text-[#0F2744] hover:bg-blue-50'
                }`}
              >
                {mode === 'fingerspell' ? 'Fingerspelling Active' : 'Start Fingerspelling'}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Banking Sign Dictionary */}
      <div className="space-y-3 pt-2 border-t border-[#DCE5F0]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-xs font-semibold uppercase tracking-wide text-[#475569]">
            Banking Sign Dictionary ({SIGN_DICTIONARY.length} Signs)
          </h5>
          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'greeting', 'banking', 'security', 'response'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setDictFilter(cat)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md capitalize border cursor-pointer ${
                  dictFilter === cat
                    ? 'bg-blue-50 border-blue-500 text-blue-800'
                    : 'bg-white border-[#DCE5F0] text-[#475569]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
          {filteredDict.map((sign) => {
            const active = mode === 'sequence' && currentSign.id === sign.id;
            return (
              <button
                key={sign.id}
                type="button"
                onClick={() => handlePickDictionarySign(sign)}
                className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-[#F8FAFC] border-[#DCE5F0] text-[#0F172A] hover:bg-blue-50 hover:border-blue-300'
                }`}
              >
                <p className="text-xs font-mono font-bold truncate">{sign.gloss}</p>
                <p
                  className={`text-[10px] truncate mt-0.5 ${
                    active ? 'text-blue-100' : 'text-[#64748B]'
                  }`}
                >
                  {sign.meaning}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-[#64748B] leading-relaxed">
        Accessibility note: Built to support Deaf and hard-of-hearing users with Sign Language Gloss ordering, facial grammar cues, handshape guides, and fingerspelling across ZSL, SASL, ASL, and BSL. For legal, regulatory, or high-value banking disputes, always pair with a certified human interpreter.
      </p>
    </div>
  );
}

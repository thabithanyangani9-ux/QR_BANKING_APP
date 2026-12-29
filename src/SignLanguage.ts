export type SignLanguageCode = 'ZSL' | 'SASL' | 'ASL' | 'BSL';

export interface SignLanguageOption {
  code: SignLanguageCode;
  name: string;
  region: string;
  grammarNote: string;
}

export const SIGN_LANGUAGE_OPTIONS: SignLanguageOption[] = [
  {
    code: 'ZSL',
    name: 'Zimbabwe Sign Language',
    region: 'Zimbabwe',
    grammarNote: 'Topic-comment structure with expressive facial grammar and two-handed visual clarity.',
  },
  {
    code: 'SASL',
    name: 'South African Sign Language',
    region: 'Southern Africa',
    grammarNote: 'Spatial referencing with clear non-manual facial markers and one-handed fingerspelling.',
  },
  {
    code: 'ASL',
    name: 'American Sign Language',
    region: 'North America / Global',
    grammarNote: 'Topic-comment syntax, raised brows for Yes/No questions, furrowed brows for WH-questions.',
  },
  {
    code: 'BSL',
    name: 'British Sign Language',
    region: 'UK / Commonwealth',
    grammarNote: 'Subject-object-verb visual ordering with expressive mouth patterns and two-handed cues.',
  },
];

export interface ArmPoseSpec {
  upper: number;
  elbow: number;
  wrist: number;
  openHand: boolean;
}

export interface SignDefinition {
  id: string;
  gloss: string;
  meaning: string;
  category: 'greeting' | 'banking' | 'security' | 'response';
  handshape: string;
  movement: string;
  facialCue: string;
  headTilt: number;
  headNod: number;
  browLift: number;
  left: ArmPoseSpec;
  right: ArmPoseSpec;
}

export const SIGN_DICTIONARY: SignDefinition[] = [
  {
    id: 'HELLO',
    gloss: 'HELLO',
    meaning: 'Hello / Greeting',
    category: 'greeting',
    handshape: 'Flat open B-hand, fingers together',
    movement: 'Raise beside forehead and wave gently outward',
    facialCue: 'Warm smile, relaxed open eyes',
    headTilt: -4,
    headNod: 1,
    browLift: -2,
    left: { upper: 14, elbow: -22, wrist: 0, openHand: true },
    right: { upper: -74, elbow: -114, wrist: 16, openHand: true },
  },
  {
    id: 'WELCOME',
    gloss: 'WELCOME',
    meaning: 'Welcome to HM QR Banking',
    category: 'greeting',
    handshape: 'Open palm facing upward',
    movement: 'Sweep smoothly inward toward chest / heart',
    facialCue: 'Inviting smile, raised eyebrows',
    headTilt: 2,
    headNod: 3,
    browLift: -2,
    left: { upper: 18, elbow: -118, wrist: -10, openHand: true },
    right: { upper: -20, elbow: 112, wrist: 8, openHand: true },
  },
  {
    id: 'SIGN_IN',
    gloss: 'SIGN-IN',
    meaning: 'Sign in to your account',
    category: 'greeting',
    handshape: 'Non-dominant flat palm; dominant index/hand guiding',
    movement: 'Move dominant hand cleanly across open base palm',
    facialCue: 'Focused, reassuring expression',
    headTilt: 2,
    headNod: 2,
    browLift: -1.5,
    left: { upper: 20, elbow: -130, wrist: -6, openHand: true },
    right: { upper: -28, elbow: 140, wrist: 16, openHand: false },
  },
  {
    id: 'VERIFY',
    gloss: 'VERIFY',
    meaning: 'Verify identity / confirm',
    category: 'security',
    handshape: 'Flat open palm with confident check tap',
    movement: 'Tap base palm gently then give subtle nod',
    facialCue: 'Attentive eyebrows, clear affirmative nod',
    headTilt: 0,
    headNod: 5,
    browLift: -1.5,
    left: { upper: 16, elbow: -120, wrist: -14, openHand: true },
    right: { upper: -24, elbow: 132, wrist: 4, openHand: true },
  },
  {
    id: 'BALANCE',
    gloss: 'BALANCE',
    meaning: 'Check available account balance',
    category: 'banking',
    handshape: 'Both hands open, palms facing downward',
    movement: 'Alternate slightly up and down like balanced scales',
    facialCue: 'Raised eyebrows when asking about balance',
    headTilt: -2,
    headNod: 0,
    browLift: -2.2,
    left: { upper: 34, elbow: -110, wrist: -16, openHand: true },
    right: { upper: -34, elbow: 100, wrist: 14, openHand: true },
  },
  {
    id: 'MONEY',
    gloss: 'MONEY',
    meaning: 'Money / Funds (USD or ZWG)',
    category: 'banking',
    handshape: 'Flat palm up; dominant hand curled/tapping',
    movement: 'Tap back of dominant hand twice onto open palm',
    facialCue: 'Neutral clear focus',
    headTilt: -3,
    headNod: 2,
    browLift: -0.8,
    left: { upper: 16, elbow: -114, wrist: -20, openHand: true },
    right: { upper: -22, elbow: 126, wrist: 22, openHand: false },
  },
  {
    id: 'SEND',
    gloss: 'SEND',
    meaning: 'Send money / transfer out',
    category: 'banking',
    handshape: 'Open hand starting near chest',
    movement: 'Extend dominant hand smoothly outward away from body',
    facialCue: 'Forward eye gaze toward recipient space',
    headTilt: -2,
    headNod: 2,
    browLift: -1,
    left: { upper: 16, elbow: -30, wrist: 0, openHand: true },
    right: { upper: -42, elbow: 96, wrist: -18, openHand: true },
  },
  {
    id: 'RECEIVE',
    gloss: 'RECEIVE',
    meaning: 'Receive money / incoming payment',
    category: 'banking',
    handshape: 'Both open hands starting slightly forward',
    movement: 'Pull hands smoothly inward toward chest',
    facialCue: 'Pleasant receptive smile',
    headTilt: 2,
    headNod: 3,
    browLift: -1.6,
    left: { upper: 26, elbow: -124, wrist: 10, openHand: true },
    right: { upper: -26, elbow: 124, wrist: -10, openHand: true },
  },
  {
    id: 'QR_CODE',
    gloss: 'QR-CODE',
    meaning: 'Signed QR payment code',
    category: 'banking',
    handshape: 'Square frame with both hands angled upright',
    movement: 'Hold hands parallel to outline a square QR frame',
    facialCue: 'Clear attentive focus on the framed space',
    headTilt: 0,
    headNod: 1,
    browLift: -1.5,
    left: { upper: 42, elbow: -132, wrist: 4, openHand: true },
    right: { upper: -42, elbow: 132, wrist: -4, openHand: true },
  },
  {
    id: 'SCAN',
    gloss: 'SCAN',
    meaning: 'Scan a QR code with camera',
    category: 'banking',
    handshape: 'Flat base palm; dominant hand sweeping sideways',
    movement: 'Move dominant hand smoothly across the framed palm',
    facialCue: 'Slight downward gaze toward scanned code',
    headTilt: 3,
    headNod: 3,
    browLift: -1,
    left: { upper: 24, elbow: -126, wrist: -8, openHand: true },
    right: { upper: -30, elbow: 112, wrist: 12, openHand: false },
  },
  {
    id: 'VAULT',
    gloss: 'VAULT',
    meaning: 'Encrypted Banking Vault',
    category: 'security',
    handshape: 'Both forearms angled across chest shield',
    movement: 'Cross forearms securely in front of heart',
    facialCue: 'Calm, confident protective expression',
    headTilt: 0,
    headNod: 2,
    browLift: -0.5,
    left: { upper: 14, elbow: -148, wrist: -12, openHand: true },
    right: { upper: -14, elbow: 148, wrist: 12, openHand: true },
  },
  {
    id: 'SAFE',
    gloss: 'SAFE',
    meaning: 'Protected / Secure',
    category: 'security',
    handshape: 'Crossed open hands turning gently outward',
    movement: 'Hold crossed briefly, then affirm with a steady nod',
    facialCue: 'Reassuring calm smile',
    headTilt: 0,
    headNod: 4,
    browLift: -1.2,
    left: { upper: 18, elbow: -142, wrist: -8, openHand: true },
    right: { upper: -18, elbow: 142, wrist: 8, openHand: true },
  },
  {
    id: 'LOCK',
    gloss: 'LOCK',
    meaning: 'Lock Vault (lost-phone protection)',
    category: 'security',
    handshape: 'Dominant hand turning down onto flat base palm',
    movement: 'Rotate firmly downward like turning a key or latch',
    facialCue: 'Firm, serious security expression',
    headTilt: -2,
    headNod: 2,
    browLift: 1.5,
    left: { upper: 16, elbow: -116, wrist: -18, openHand: true },
    right: { upper: -18, elbow: 132, wrist: 28, openHand: false },
  },
  {
    id: 'PIN',
    gloss: 'PIN',
    meaning: 'Secret Vault PIN (never share)',
    category: 'security',
    handshape: 'Index tapping imaginary keypad privately',
    movement: 'Light discreet finger taps close to chest',
    facialCue: 'Private, alert focus — keep confidential',
    headTilt: 3,
    headNod: 1,
    browLift: 1,
    left: { upper: 20, elbow: -118, wrist: -12, openHand: true },
    right: { upper: -20, elbow: 134, wrist: 14, openHand: false },
  },
  {
    id: 'FRAUD',
    gloss: 'FRAUD',
    meaning: 'Suspicious activity / Fraud alert',
    category: 'security',
    handshape: 'Dominant hand raised firmly; caution posture',
    movement: 'Raise open palm sharply forward in warning pause',
    facialCue: 'Furrowed eyebrows, serious warning expression',
    headTilt: -4,
    headNod: 0,
    browLift: 2.8,
    left: { upper: 18, elbow: -112, wrist: 0, openHand: true },
    right: { upper: -66, elbow: -96, wrist: 0, openHand: true },
  },
  {
    id: 'STOP',
    gloss: 'STOP',
    meaning: 'Stop — do not send payment yet',
    category: 'security',
    handshape: 'Open flat palm held upright facing viewer',
    movement: 'Hold firm stop hand steadily forward',
    facialCue: 'Serious firm eyes, head slight shake',
    headTilt: -5,
    headNod: 0,
    browLift: 2.6,
    left: { upper: 14, elbow: -26, wrist: 0, openHand: true },
    right: { upper: -62, elbow: -104, wrist: -6, openHand: true },
  },
  {
    id: 'WARNING',
    gloss: 'WARNING',
    meaning: 'Caution / Review carefully',
    category: 'security',
    handshape: 'Dominant hand tapping lightly beside shoulder',
    movement: 'Two alert rhythmic pauses at chest height',
    facialCue: 'Wide attentive eyes, furrowed brow',
    headTilt: 4,
    headNod: 2,
    browLift: 2.2,
    left: { upper: 22, elbow: -118, wrist: -8, openHand: true },
    right: { upper: -54, elbow: -86, wrist: 14, openHand: false },
  },
  {
    id: 'HELP',
    gloss: 'HELP',
    meaning: 'Help / Customer Support',
    category: 'greeting',
    handshape: 'Both hands raised upward, open supportive palms',
    movement: 'Lift both supportive palms upward slightly',
    facialCue: 'Kind, attentive, open eyebrows',
    headTilt: 3,
    headNod: 2,
    browLift: -2,
    left: { upper: 28, elbow: -108, wrist: -12, openHand: true },
    right: { upper: -28, elbow: 108, wrist: 12, openHand: true },
  },
  {
    id: 'BANK',
    gloss: 'BANK',
    meaning: 'Bank account / Settlement details',
    category: 'banking',
    handshape: 'Both hands upright framing a stable building',
    movement: 'Hold hands steadily side-by-side in front of torso',
    facialCue: 'Calm professional confidence',
    headTilt: 0,
    headNod: 1,
    browLift: -0.5,
    left: { upper: 36, elbow: -126, wrist: -4, openHand: true },
    right: { upper: -36, elbow: 126, wrist: 4, openHand: true },
  },
  {
    id: 'CARD',
    gloss: 'CARD',
    meaning: 'Digital Bank Card with QR',
    category: 'banking',
    handshape: 'Hands outlining a rectangular card shape',
    movement: 'Draw horizontal card width smoothly in front of chest',
    facialCue: 'Clear neutral expression',
    headTilt: 0,
    headNod: 1,
    browLift: -1,
    left: { upper: 38, elbow: -118, wrist: 0, openHand: false },
    right: { upper: -38, elbow: 118, wrist: 0, openHand: false },
  },
  {
    id: 'THANK_YOU',
    gloss: 'THANK-YOU',
    meaning: 'Thank you',
    category: 'greeting',
    handshape: 'Flat open B-hand starting near chin',
    movement: 'Sweep smoothly forward and slightly downward',
    facialCue: 'Warm grateful smile and gentle nod',
    headTilt: 0,
    headNod: 5,
    browLift: -1.8,
    left: { upper: 12, elbow: -20, wrist: 0, openHand: true },
    right: { upper: -34, elbow: 134, wrist: -14, openHand: true },
  },
  {
    id: 'YES',
    gloss: 'YES',
    meaning: 'Yes / Confirmed',
    category: 'response',
    handshape: 'Confident hand nod at shoulder height',
    movement: 'Dip wrist softly forward while nodding head',
    facialCue: 'Clear affirmative head nod, gentle smile',
    headTilt: 0,
    headNod: 6,
    browLift: -1.5,
    left: { upper: 14, elbow: -22, wrist: 0, openHand: true },
    right: { upper: -46, elbow: -90, wrist: 18, openHand: false },
  },
  {
    id: 'NO',
    gloss: 'NO',
    meaning: 'No / Declined',
    category: 'response',
    handshape: 'Raised open palm shifting side-to-side',
    movement: 'Small firm horizontal sweep with gentle head shake',
    facialCue: 'Clear polite head shake, furrowed brow',
    headTilt: -5,
    headNod: 0,
    browLift: 1.8,
    left: { upper: 14, elbow: -22, wrist: 0, openHand: true },
    right: { upper: -50, elbow: -98, wrist: -14, openHand: false },
  },
  {
    id: 'QUESTION',
    gloss: 'QUESTION',
    meaning: 'Do you have a question?',
    category: 'response',
    handshape: 'Index finger tracing question curve gently',
    movement: 'Small upward arc in front of chest',
    facialCue: 'Raised eyebrows for Yes/No question',
    headTilt: 5,
    headNod: 1,
    browLift: -2.8,
    left: { upper: 16, elbow: -24, wrist: 0, openHand: true },
    right: { upper: -56, elbow: -108, wrist: 12, openHand: false },
  },
];

const SIGN_BY_ID = new Map<string, SignDefinition>(
  SIGN_DICTIONARY.map((s) => [s.id.toUpperCase(), s]),
);

const KEYWORD_ALIASES: [RegExp, string][] = [
  [/\b(hello|hi|hey|greet|greetings)\b/, 'HELLO'],
  [/\b(welcome)\b/, 'WELCOME'],
  [/\b(sign in|login|log in|signin)\b/, 'SIGN_IN'],
  [/\b(verify|verified|confirm|google|identity)\b/, 'VERIFY'],
  [/\b(balance|balances|available|how much)\b/, 'BALANCE'],
  [/\b(money|usd|zwg|funds|cash|amount|budget)\b/, 'MONEY'],
  [/\b(send|pay|transfer|payment)\b/, 'SEND'],
  [/\b(receive|incoming|deposit|received)\b/, 'RECEIVE'],
  [/\b(qr code|qr)\b/, 'QR_CODE'],
  [/\b(scan|scanner|camera)\b/, 'SCAN'],
  [/\b(vault)\b/, 'VAULT'],
  [/\b(safe|secure|protected|protection)\b/, 'SAFE'],
  [/\b(lock|lost|freeze)\b/, 'LOCK'],
  [/\b(pin|password|biometric)\b/, 'PIN'],
  [/\b(fraud|scam|phishing|suspicious)\b/, 'FRAUD'],
  [/\b(stop|block|blocked|danger)\b/, 'STOP'],
  [/\b(warning|alert|caution|risk)\b/, 'WARNING'],
  [/\b(help|support|assist|please)\b/, 'HELP'],
  [/\b(bank|account|settlement)\b/, 'BANK'],
  [/\b(card)\b/, 'CARD'],
  [/\b(thank|thanks)\b/, 'THANK_YOU'],
  [/\b(yes|ok|okay|done|allow)\b/, 'YES'],
  [/\b(no|never|hold|deny|decline)\b/, 'NO'],
  [/\b(question|what|where|why|how|\?)\b/, 'QUESTION'],
];

export function getSignById(id: string): SignDefinition | undefined {
  const normalized = id.toUpperCase().replace(/[\s-]+/g, '_');
  return SIGN_BY_ID.get(normalized);
}

export function resolveSignsFromText(text: string): SignDefinition[] {
  const lower = text.toLowerCase();
  const seen = new Set<string>();
  const matches: { pos: number; sign: SignDefinition }[] = [];

  for (const [regex, id] of KEYWORD_ALIASES) {
    const match = regex.exec(lower);
    if (match && !seen.has(id)) {
      const sign = SIGN_BY_ID.get(id);
      if (sign) {
        seen.add(id);
        matches.push({ pos: match.index, sign });
      }
    }
  }

  matches.sort((a, b) => a.pos - b.pos);
  if (matches.length === 0) {
    return [SIGN_BY_ID.get('HELLO')!, SIGN_BY_ID.get('HELP')!];
  }
  return matches.slice(0, 10).map((m) => m.sign);
}

// Alternating hand poses for manual fingerspelling cues (A–Z / 0–9)
export function getFingerspellPose(char: string, index: number): SignDefinition {
  const ch = char.toUpperCase();
  const waveOffset = (index % 3) * 6;
  return {
    id: `FS_${ch}`,
    gloss: ch === ' ' ? 'PAUSE' : ch,
    meaning: ch === ' ' ? 'Word pause' : `Fingerspell letter "${ch}"`,
    category: 'response',
    handshape: ch === ' ' ? 'Brief neutral pause between words' : `Manual handshape for "${ch}" held clearly at chest height`,
    movement: 'Hold dominant hand steady beside shoulder for clear visual reading',
    facialCue: 'Neutral attentive eyes looking at signer',
    headTilt: 2,
    headNod: 0,
    browLift: -0.8,
    left: { upper: 16, elbow: -26, wrist: 0, openHand: true },
    right: {
      upper: -(56 + waveOffset),
      elbow: -(96 + (index % 2) * 14),
      wrist: (index % 2 === 0 ? 12 : -10),
      openHand: 'AEIOU'.includes(ch),
    },
  };
}

import { useEffect, useState } from 'react';
import { Hand, Volume2, VolumeX, Sparkles, LogIn } from 'lucide-react';
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../voice';
import type { SupportedLanguage } from '../types';
import type { SignDefinition } from '../signLanguage';

export type AvatarGestureMode =
  | 'idle'
  | 'wave'
  | 'sign_in'
  | 'signing'
  | 'explain'
  | 'listen';

type MouthShape = 'rest' | 'small' | 'open' | 'round' | 'wide';

interface ArmPose {
  upper: number;
  elbow: number;
  wrist: number;
  openHand: boolean;
}

interface PresenterPose {
  label: string;
  caption: string;
  headTilt: number;
  headNod: number;
  browLift: number;
  left: ArmPose;
  right: ArmPose;
}

const SIGNING_SEQUENCE: PresenterPose[] = [
  {
    label: 'HELLO',
    caption: 'Signing: Hello — open hand waving beside face',
    headTilt: -4,
    headNod: 0,
    browLift: -2,
    left: { upper: 16, elbow: -26, wrist: 0, openHand: true },
    right: { upper: -72, elbow: -116, wrist: 12, openHand: true },
  },
  {
    label: 'WELCOME',
    caption: 'Signing: Welcome — sweeping open hand toward heart',
    headTilt: 2,
    headNod: 3,
    browLift: -1.5,
    left: { upper: 18, elbow: -118, wrist: -10, openHand: true },
    right: { upper: -20, elbow: 112, wrist: 8, openHand: true },
  },
  {
    label: 'SIGN IN',
    caption: 'Signing: Sign In — welcoming hand guiding to your account',
    headTilt: 3,
    headNod: 2,
    browLift: -2,
    left: { upper: 20, elbow: -130, wrist: -6, openHand: true },
    right: { upper: -26, elbow: 138, wrist: 16, openHand: false },
  },
  {
    label: 'VAULT SAFE',
    caption: 'Signing: Vault Safe — arms crossed softly over chest shield',
    headTilt: 0,
    headNod: 1,
    browLift: -0.5,
    left: { upper: 14, elbow: -148, wrist: -12, openHand: true },
    right: { upper: -14, elbow: 148, wrist: 12, openHand: true },
  },
  {
    label: 'MONEY & QR',
    caption: 'Signing: Money — tapping hand softly over open palm',
    headTilt: -3,
    headNod: 2,
    browLift: -1,
    left: { upper: 16, elbow: -114, wrist: -20, openHand: true },
    right: { upper: -22, elbow: 126, wrist: 22, openHand: false },
  },
  {
    label: 'HELP YOU',
    caption: 'Signing: Help — open supportive palms raised upward',
    headTilt: 4,
    headNod: 1,
    browLift: -2,
    left: { upper: 28, elbow: -108, wrist: -12, openHand: true },
    right: { upper: -28, elbow: 108, wrist: 12, openHand: true },
  },
  {
    label: 'THANK YOU',
    caption: 'Signing: Thank You — smooth hand sweeping outward',
    headTilt: 0,
    headNod: 4,
    browLift: -1.5,
    left: { upper: 12, elbow: -20, wrist: 0, openHand: true },
    right: { upper: -34, elbow: 134, wrist: -14, openHand: true },
  },
];

const EXPLAIN_POSES: PresenterPose[] = [
  {
    label: 'EXPLAINING',
    caption: 'Harmzy is speaking and explaining clearly',
    headTilt: -2,
    headNod: 2,
    browLift: -1.2,
    left: { upper: 22, elbow: -112, wrist: -10, openHand: true },
    right: { upper: -18, elbow: 92, wrist: 8, openHand: true },
  },
  {
    label: 'EXPLAINING',
    caption: 'Harmzy is speaking and explaining clearly',
    headTilt: 3,
    headNod: 0,
    browLift: -0.6,
    left: { upper: 16, elbow: -88, wrist: -6, openHand: true },
    right: { upper: -26, elbow: 118, wrist: 14, openHand: true },
  },
  {
    label: 'EXPLAINING',
    caption: 'Harmzy is speaking and explaining clearly',
    headTilt: -1,
    headNod: 3,
    browLift: -1.8,
    left: { upper: 24, elbow: -122, wrist: 8, openHand: true },
    right: { upper: -22, elbow: 112, wrist: -8, openHand: true },
  },
];

const STATIC_POSES: Record<'idle' | 'listen' | 'wave_a' | 'wave_b' | 'signin_a' | 'signin_b', PresenterPose> = {
  idle: {
    label: 'READY',
    caption: 'Ready to talk, explain, and assist with sign language cues',
    headTilt: 0,
    headNod: 0,
    browLift: 0,
    left: { upper: 12, elbow: -18, wrist: 0, openHand: true },
    right: { upper: -12, elbow: 18, wrist: 0, openHand: true },
  },
  listen: {
    label: 'LISTENING',
    caption: 'Listening carefully to your voice command…',
    headTilt: 5,
    headNod: 2,
    browLift: -2,
    left: { upper: 18, elbow: -100, wrist: -8, openHand: true },
    right: { upper: -16, elbow: 96, wrist: 8, openHand: true },
  },
  wave_a: {
    label: 'HELLO',
    caption: 'Waving hello — welcome to HM QR Banking',
    headTilt: -4,
    headNod: 1,
    browLift: -2,
    left: { upper: 14, elbow: -22, wrist: 0, openHand: true },
    right: { upper: -74, elbow: -112, wrist: 20, openHand: true },
  },
  wave_b: {
    label: 'HELLO',
    caption: 'Waving hello — welcome to HM QR Banking',
    headTilt: -1,
    headNod: 2,
    browLift: -1.5,
    left: { upper: 14, elbow: -22, wrist: 0, openHand: true },
    right: { upper: -70, elbow: -118, wrist: -16, openHand: true },
  },
  signin_a: {
    label: 'SIGN IN',
    caption: 'Sign In: verify your real Google account, then unlock your Vault',
    headTilt: 2,
    headNod: 2,
    browLift: -1.8,
    left: { upper: 20, elbow: -128, wrist: -10, openHand: true },
    right: { upper: -28, elbow: 142, wrist: 18, openHand: false },
  },
  signin_b: {
    label: 'SIGN IN',
    caption: 'Sign In: verify your real Google account, then unlock your Vault',
    headTilt: 0,
    headNod: 4,
    browLift: -1.2,
    left: { upper: 18, elbow: -122, wrist: -12, openHand: true },
    right: { upper: -24, elbow: 120, wrist: 4, openHand: true },
  },
};

interface HarmzyAvatarProps {
  speaking?: boolean;
  listening?: boolean;
  signingEnabled?: boolean;
  onToggleSigning?: () => void;
  language?: SupportedLanguage;
  lastMessageText?: string;
  compact?: boolean;
  variant?: 'full' | 'compact' | 'signin';
  initialMode?: AvatarGestureMode;
  onSpeakingChange?: (speaking: boolean) => void;
  overridePose?: SignDefinition | null;
  fingerspellChar?: string | null;
  hideControls?: boolean;
}

function HandGraphic({ openHand, side }: { openHand: boolean; side: 'left' | 'right' }) {
  const dir = side === 'left' ? -1 : 1;
  return (
    <g>
      {/* Palm */}
      <ellipse cx={0} cy={6} rx={7.5} ry={8.5} fill="#E4B089" stroke="#C58B62" strokeWidth={0.8} />
      {openHand ? (
        <>
          {/* Open fingers (expressive signing / waving hand) */}
          <rect x={-7.5} y={8} width={3.2} height={11} rx={1.6} fill="#E4B089" transform="rotate(14 -6 8)" />
          <rect x={-3.6} y={9.5} width={3.3} height={13} rx={1.65} fill="#E4B089" transform="rotate(4 -2 9)" />
          <rect x={0.4} y={9.5} width={3.3} height={12.5} rx={1.65} fill="#E4B089" transform="rotate(-4 2 9)" />
          <rect x={4.3} y={8.5} width={2.9} height={10} rx={1.45} fill="#E4B089" transform="rotate(-12 5 8)" />
          {/* Thumb */}
          <rect
            x={dir > 0 ? 5.5 : -9.5}
            y={2}
            width={4}
            height={9.5}
            rx={2}
            fill="#E4B089"
            transform={`rotate(${dir * -38} ${dir > 0 ? 7 : -7} 4)`}
          />
        </>
      ) : (
        <>
          {/* Sign-In pointing / tapping gesture hand */}
          <rect x={-2.2} y={9.5} width={3.8} height={13.5} rx={1.9} fill="#E4B089" />
          <rect x={2} y={8} width={3.4} height={6.2} rx={1.7} fill="#D9A077" />
          <rect x={-5.8} y={8} width={3.2} height={5.6} rx={1.6} fill="#D9A077" />
          <rect
            x={dir > 0 ? 5 : -8.8}
            y={2.5}
            width={3.8}
            height={8.2}
            rx={1.9}
            fill="#E4B089"
            transform={`rotate(${dir * -32} ${dir > 0 ? 6 : -6} 4)`}
          />
        </>
      )}
    </g>
  );
}

function MouthGraphic({ shape }: { shape: MouthShape }) {
  if (shape === 'open') {
    return (
      <g>
        <ellipse cx={140} cy={101} rx={9.5} ry={6.5} fill="#6B1F2A" />
        <rect x={133} y={96} width={14} height={3.2} rx={1.4} fill="#FFFFFF" />
        <ellipse cx={140} cy={105} rx={5.8} ry={2.4} fill="#C25967" />
      </g>
    );
  }
  if (shape === 'round') {
    return (
      <g>
        <ellipse cx={140} cy={101} rx={5.8} ry={6.2} fill="#6B1F2A" />
        <ellipse cx={140} cy={104.5} rx={3.5} ry={1.8} fill="#C25967" />
      </g>
    );
  }
  if (shape === 'wide') {
    return (
      <g>
        <path
          d="M 129 98.5 Q 140 106.5 151 98.5 Q 140 100.5 129 98.5 Z"
          fill="#6B1F2A"
        />
        <path d="M 131.5 99.5 Q 140 101.8 148.5 99.5" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (shape === 'small') {
    return (
      <path
        d="M 131.5 99.5 Q 140 104 148.5 99.5"
        stroke="#7D2B37"
        strokeWidth={2.6}
        fill="none"
        strokeLinecap="round"
      />
    );
  }
  return (
    <path
      d="M 130 98.5 Q 140 105.5 150 98.5"
      stroke="#8A343E"
      strokeWidth={2.3}
      fill="none"
      strokeLinecap="round"
    />
  );
}

export function HarmzyAvatar({
  speaking = false,
  listening = false,
  signingEnabled,
  onToggleSigning,
  language = 'en',
  lastMessageText,
  variant = 'full',
  initialMode = 'idle',
  onSpeakingChange,
  overridePose = null,
  fingerspellChar = null,
  hideControls = false,
}: HarmzyAvatarProps) {
  const [internalSigning, setInternalSigning] = useState(
    initialMode === 'signing' || variant === 'full',
  );
  const signing = signingEnabled ?? internalSigning;

  const [demoMode, setDemoMode] = useState<AvatarGestureMode | null>(
    initialMode === 'wave' || initialMode === 'sign_in' ? initialMode : null,
  );
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const isSpeaking = speaking || localSpeaking;

  const [stepIdx, setStepIdx] = useState(0);
  const [subBeat, setSubBeat] = useState(0);
  const [blinking, setBlinking] = useState(false);
  const [breathUp, setBreathUp] = useState(false);
  const [mouth, setMouth] = useState<MouthShape>('rest');

  // Determine active gesture state
  const activeMode: AvatarGestureMode = listening
    ? 'listen'
    : demoMode
      ? demoMode
      : signing && isSpeaking
        ? 'signing'
        : isSpeaking
          ? 'explain'
          : signing
            ? 'signing'
            : 'idle';

  // Automatic greeting wave finishes cleanly after ~4s if triggered on Sign In mount
  useEffect(() => {
    if (demoMode === 'wave' || demoMode === 'sign_in') {
      const t = window.setTimeout(() => setDemoMode(null), 5500);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [demoMode]);

  // Natural blinking rhythm
  useEffect(() => {
    let blinkTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimeout = window.setTimeout(() => setBlinking(false), 160);
    }, 3600);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  // Gentle breathing oscillation
  useEffect(() => {
    const interval = window.setInterval(() => {
      setBreathUp((b) => !b);
    }, 1800);
    return () => window.clearInterval(interval);
  }, []);

  // Hand gesture sequence ticker
  useEffect(() => {
    if (activeMode === 'idle' || activeMode === 'listen') return undefined;
    const speed =
      activeMode === 'wave'
        ? 520
        : activeMode === 'sign_in'
          ? 900
          : activeMode === 'explain'
            ? 1250
            : 2100;
    const interval = window.setInterval(() => {
      setStepIdx((i) => i + 1);
      setSubBeat((b) => b + 1);
    }, speed);
    return () => window.clearInterval(interval);
  }, [activeMode]);

  // Dynamic lip-sync mouth viseme ticker while talking
  useEffect(() => {
    if (!isSpeaking) {
      setMouth('rest');
      return undefined;
    }
    const visemes: MouthShape[] = ['small', 'open', 'wide', 'small', 'round', 'open', 'small', 'wide'];
    let idx = 0;
    const interval = window.setInterval(() => {
      setMouth(visemes[idx % visemes.length]);
      idx += 1;
    }, 145);
    return () => window.clearInterval(interval);
  }, [isSpeaking]);

  // Resolve current kinematic pose
  let pose: PresenterPose;
  if (overridePose) {
    pose = {
      label: overridePose.gloss,
      caption: overridePose.meaning,
      headTilt: overridePose.headTilt,
      headNod: overridePose.headNod,
      browLift: overridePose.browLift,
      left: overridePose.left,
      right: overridePose.right,
    };
  } else if (activeMode === 'listen') {
    pose = STATIC_POSES.listen;
  } else if (activeMode === 'wave') {
    pose = subBeat % 2 === 0 ? STATIC_POSES.wave_a : STATIC_POSES.wave_b;
  } else if (activeMode === 'sign_in') {
    pose = subBeat % 2 === 0 ? STATIC_POSES.signin_a : STATIC_POSES.signin_b;
  } else if (activeMode === 'explain') {
    pose = EXPLAIN_POSES[stepIdx % EXPLAIN_POSES.length];
  } else if (activeMode === 'signing') {
    pose = SIGNING_SEQUENCE[stepIdx % SIGNING_SEQUENCE.length];
  } else {
    pose = STATIC_POSES.idle;
  }

  const handleToggleSigning = () => {
    setDemoMode(null);
    if (onToggleSigning) {
      onToggleSigning();
    } else {
      setInternalSigning((s) => !s);
    }
  };

  const handleSpeakGreeting = (text: string, gesture: AvatarGestureMode) => {
    if (isSpeaking) {
      stopSpeaking();
      setLocalSpeaking(false);
      onSpeakingChange?.(false);
      setDemoMode(null);
      return;
    }
    setDemoMode(gesture);
    if (!isSpeechSynthesisSupported()) {
      setLocalSpeaking(true);
      onSpeakingChange?.(true);
      window.setTimeout(() => {
        setLocalSpeaking(false);
        onSpeakingChange?.(false);
      }, 3600);
      return;
    }
    speakText(text, language, {
      onStart: () => {
        setLocalSpeaking(true);
        onSpeakingChange?.(true);
      },
      onEnd: () => {
        setLocalSpeaking(false);
        onSpeakingChange?.(false);
      },
    });
  };

  const greetingText =
    variant === 'signin'
      ? 'Hello and welcome to HM QR Banking, made by Harmony Mugadza. Please sign in with your verified Google account, then unlock your Banking Vault with your PIN or password.'
      : lastMessageText ||
        'Hello! I am Harmzy AI. I can talk with you, move my hands with sign language cues, explain your transactions, and guide you safely through HM QR Banking.';

  const armTransition = 'transform 0.52s cubic-bezier(0.22, 1, 0.36, 1)';
  const torsoOffsetY = breathUp ? -1.8 : 0;

  const avatarSvg = (
    <div
      className={`relative rounded-xl overflow-hidden border border-[#DCE5F0] bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFFFF] shrink-0 ${
        variant === 'compact'
          ? 'w-[104px] h-[94px]'
          : variant === 'signin'
            ? 'w-[122px] h-[112px]'
            : 'w-full max-w-[260px] h-[220px] mx-auto'
      }`}
    >
      {/* Subtle listening / speaking pulse ring */}
      {(listening || isSpeaking) && (
        <div
          className={`pointer-events-none absolute inset-3 rounded-full border-2 animate-ping opacity-20 ${
            listening ? 'border-red-500' : 'border-blue-600'
          }`}
        />
      )}

      <svg
        viewBox="0 0 280 250"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Harmzy AI presenter: ${pose.caption}`}
      >
        <defs>
          <radialGradient id="hmStudioHalo" cx="50%" cy="38%" r="55%">
            <stop offset="0%" stopColor="#DBEAFE" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#EFF6FF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hmBlazer" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#16355C" />
            <stop offset="100%" stopColor="#0F2744" />
          </linearGradient>
        </defs>

        {/* Soft studio backdrop glow */}
        <circle cx={140} cy={112} r={96} fill="url(#hmStudioHalo)" />

        {/* Torso + Breathing group */}
        <g style={{ transform: `translateY(${torsoOffsetY}px)`, transition: 'transform 1.6s ease-in-out' }}>
          {/* Tailored Navy Blazer Body */}
          <path
            d="M 76 254 L 80 166 C 81 151 96 142 118 140 L 162 140 C 184 142 199 151 200 166 L 204 254 Z"
            fill="url(#hmBlazer)"
          />
          {/* Crisp White Collared Shirt */}
          <polygon points="118,140 162,140 140,214" fill="#FFFFFF" />
          {/* Royal Blue Tie / Accent */}
          <polygon points="135,146 145,146 147,154 140,206 133,154" fill="#1D4ED8" />
          {/* Collar lapels */}
          <polygon points="118,140 134,142 128,162" fill="#E2E8F0" />
          <polygon points="162,140 146,142 152,162" fill="#E2E8F0" />
          {/* Blazer lapels */}
          <path d="M 118 140 L 140 214 L 116 196 L 106 154 Z" fill="#0B1E35" />
          <path d="M 162 140 L 140 214 L 164 196 L 174 154 Z" fill="#0B1E35" />
          {/* Subtle silver HM lapel pin */}
          <circle cx={163} cy={176} r={3.2} fill="#60A5FA" />

          {/* Neck */}
          <rect x={127} y={114} width={26} height={32} rx={10} fill="#D9A077" />
          <path d="M 127 124 Q 140 133 153 124 L 153 114 L 127 114 Z" fill="#C48961" opacity={0.45} />

          {/* Articulated Head */}
          <g
            style={{
              transform: `translate(140px, 122px) rotate(${pose.headTilt}deg) translate(-140px, -122px) translateY(${pose.headNod}px)`,
              transition: armTransition,
            }}
          >
            {/* Ears */}
            <ellipse cx={103} cy={86} rx={6.5} ry={10.5} fill="#D9A077" />
            <ellipse cx={177} cy={86} rx={6.5} ry={10.5} fill="#D9A077" />

            {/* Face */}
            <ellipse cx={140} cy={84} rx={36.5} ry={43.5} fill="#E7B58E" />
            {/* Soft warm cheek highlights */}
            <ellipse cx={119} cy={92} rx={7} ry={4.2} fill="#D88A7C" opacity={0.22} />
            <ellipse cx={161} cy={92} rx={7} ry={4.2} fill="#D88A7C" opacity={0.22} />

            {/* Hair */}
            <path
              d="M 103 80 C 102 44 121 31 140 31 C 160 31 178 44 177 80 C 173 61 163 51 140 50 C 118 51 108 61 103 80 Z"
              fill="#1E293B"
            />
            <path
              d="M 111 54 C 122 42 146 39 165 48 C 154 45 129 46 111 54 Z"
              fill="#334155"
              opacity={0.75}
            />

            {/* Eyebrows */}
            <g style={{ transform: `translateY(${pose.browLift}px)`, transition: armTransition }}>
              <path d="M 117 70 Q 125.5 66 134 69.5" stroke="#1E293B" strokeWidth={2.7} fill="none" strokeLinecap="round" />
              <path d="M 146 69.5 Q 154.5 66 163 70" stroke="#1E293B" strokeWidth={2.7} fill="none" strokeLinecap="round" />
            </g>

            {/* Eyes with natural blinking */}
            {blinking ? (
              <>
                <path d="M 119 81 Q 126 84 133 81" stroke="#1E293B" strokeWidth={2.4} fill="none" strokeLinecap="round" />
                <path d="M 147 81 Q 154 84 161 81" stroke="#1E293B" strokeWidth={2.4} fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cx={126} cy={80} rx={5.2} ry={5.5} fill="#FFFFFF" />
                <circle cx={126} cy={80.2} r={3.1} fill="#0F172A" />
                <circle cx={127.2} cy={79} r={1.1} fill="#FFFFFF" />

                <ellipse cx={154} cy={80} rx={5.2} ry={5.5} fill="#FFFFFF" />
                <circle cx={154} cy={80.2} r={3.1} fill="#0F172A" />
                <circle cx={155.2} cy={79} r={1.1} fill="#FFFFFF" />
              </>
            )}

            {/* Nose */}
            <path d="M 140 80 L 138 91 Q 140 93.5 143 91" stroke="#C58B62" strokeWidth={1.8} fill="none" strokeLinecap="round" />

            {/* Talking Lip-Sync Mouth */}
            <MouthGraphic shape={mouth} />
          </g>

          {/* Left Arm (Viewer's Left / Presenter's Right) */}
          <g
            style={{
              transform: `translate(86px, 156px) rotate(${pose.left.upper}deg)`,
              transition: armTransition,
            }}
          >
            {/* Upper Arm Sleeve */}
            <rect x={-12} y={-6} width={24} height={56} rx={12} fill="#143257" />
            {/* Forearm pivoting from elbow (0, 46) */}
            <g
              style={{
                transform: `translate(0px, 46px) rotate(${pose.left.elbow}deg)`,
                transition: armTransition,
              }}
            >
              <rect x={-10} y={-5} width={20} height={49} rx={10} fill="#1D4270" />
              {/* Crisp white shirt cuff */}
              <rect x={-8.5} y={38} width={17} height={6} rx={2} fill="#FFFFFF" />
              {/* Wrist & Articulated Hand */}
              <g
                style={{
                  transform: `translate(0px, 44px) rotate(${pose.left.wrist}deg)`,
                  transition: armTransition,
                }}
              >
                <HandGraphic openHand={pose.left.openHand} side="left" />
              </g>
            </g>
          </g>

          {/* Right Arm (Viewer's Right / Presenter's Left) */}
          <g
            style={{
              transform: `translate(194px, 156px) rotate(${pose.right.upper}deg)`,
              transition: armTransition,
            }}
          >
            {/* Upper Arm Sleeve */}
            <rect x={-12} y={-6} width={24} height={56} rx={12} fill="#143257" />
            {/* Forearm pivoting from elbow (0, 46) */}
            <g
              style={{
                transform: `translate(0px, 46px) rotate(${pose.right.elbow}deg)`,
                transition: armTransition,
              }}
            >
              <rect x={-10} y={-5} width={20} height={49} rx={10} fill="#1D4270" />
              {/* Crisp white shirt cuff */}
              <rect x={-8.5} y={38} width={17} height={6} rx={2} fill="#FFFFFF" />
              {/* Wrist & Articulated Hand */}
              <g
                style={{
                  transform: `translate(0px, 44px) rotate(${pose.right.wrist}deg)`,
                  transition: armTransition,
                }}
              >
                <HandGraphic openHand={pose.right.openHand} side="right" />
              </g>
            </g>
          </g>
        </g>
      </svg>

      {/* Fingerspelling visual letter cue */}
      {fingerspellChar && (
        <div className="absolute top-2 right-2 w-11 h-11 rounded-lg bg-[#0F2744] text-white border-2 border-blue-400 flex items-center justify-center font-display text-xl font-bold shadow-md">
          {fingerspellChar}
        </div>
      )}

      {/* Live Gesture / Sign Caption Readout */}
      <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-center">
        <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wide bg-[#0F2744]/90 text-white rounded-md truncate max-w-full">
          {pose.label}
        </span>
      </div>
    </div>
  );

  if (hideControls) {
    return avatarSvg;
  }

  // Compact horizontal strip for dashboard Harmzy card
  if (variant === 'compact') {
    return (
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#DCE5F0] flex items-center gap-3">
        {avatarSvg}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#0F2744] truncate">
              Harmzy Presenter
            </p>
            <span className="text-[10px] font-medium text-blue-700 shrink-0">
              {isSpeaking ? 'Talking' : signing ? 'Signing' : 'Ready'}
            </span>
          </div>
          <p className="text-[11px] text-[#475569] leading-snug line-clamp-2">
            {pose.caption}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSigning}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold rounded-md border cursor-pointer ${
                signing
                  ? 'bg-blue-700 border-blue-700 text-white'
                  : 'bg-white border-[#CBD8E8] text-[#475569] hover:text-blue-700'
              }`}
            >
              <Hand className="w-3 h-3" />
              {signing ? 'Signing On' : 'Signing'}
            </button>
            <button
              type="button"
              onClick={() => handleSpeakGreeting(greetingText, 'sign_in')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium bg-white border border-[#CBD8E8] text-[#0F2744] hover:bg-blue-50 rounded-md cursor-pointer"
            >
              {isSpeaking ? <VolumeX className="w-3 h-3 text-blue-700" /> : <Volume2 className="w-3 h-3 text-blue-700" />}
              {isSpeaking ? 'Stop' : 'Talk'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Welcoming presenter block inside the Sign In card
  if (variant === 'signin') {
    return (
      <div className="rounded-xl border border-blue-100 bg-[#F4F7FB] p-3.5 flex items-center gap-3.5">
        {avatarSvg}
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-xs font-display font-bold text-[#0F2744] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              Harmzy AI Sign-In Guide
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
              {pose.caption}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSpeakGreeting(greetingText, 'sign_in')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
            >
              {isSpeaking ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
              {isSpeaking ? 'Stop Voice' : 'Hear Welcome'}
            </button>
            <button
              type="button"
              onClick={() => setDemoMode('sign_in')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
            >
              <LogIn className="w-3 h-3 text-blue-700" />
              Sign In Gesture
            </button>
            <button
              type="button"
              onClick={handleToggleSigning}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border cursor-pointer ${
                signing
                  ? 'bg-blue-50 border-blue-400 text-blue-800'
                  : 'bg-white border-[#CBD8E8] text-slate-600'
              }`}
            >
              <Hand className="w-3 h-3" />
              {signing ? 'Signing On' : 'Signing'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Full studio panel inside Harmzy AI
  return (
    <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#DCE5F0] flex flex-col md:flex-row items-center gap-5">
      {avatarSvg}
      <div className="flex-1 min-w-0 space-y-3 text-center md:text-left">
        <div>
          <p className="text-sm font-display font-bold text-[#0F2744]">
            Harmzy AI Interactive Presenter
          </p>
          <p className="text-xs text-[#475569] mt-1 leading-relaxed">
            {pose.caption}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
          <button
            type="button"
            onClick={() => handleSpeakGreeting(greetingText, isSpeaking ? 'idle' : 'explain')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Stop Talking' : 'Talk & Explain'}
          </button>

          <button
            type="button"
            onClick={handleToggleSigning}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              signing
                ? 'bg-blue-50 border-blue-500 text-blue-800'
                : 'bg-white border-[#CBD8E8] text-[#0F2744] hover:bg-blue-50'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            {signing ? 'Sign Language On' : 'Enable Sign Language'}
          </button>

          <button
            type="button"
            onClick={() => setDemoMode('wave')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
          >
            Wave Hello
          </button>

          <button
            type="button"
            onClick={() => setDemoMode('sign_in')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] bg-white hover:bg-blue-50 border border-[#CBD8E8] rounded-lg cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-blue-700" />
            Sign In Gesture
          </button>
        </div>

        <p className="text-[11px] text-[#64748B]">
          Visual sign-language-inspired cues paired with live text captions to assist accessibility — not a certified human interpreter.
        </p>
      </div>
    </div>
  );
}

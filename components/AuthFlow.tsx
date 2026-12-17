'use client';

import {
  BarChart3,
  Building2,
  KeyRound,
  MapPin,
  Phone,
  Shield,
  UserCheck,
  Volume2,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Input, Select, Stepper, useToast } from '@/components/ui';
import type { Locale } from '@/lib/i18n/locales';

export interface AuthVillageOption {
  id: string;
  name: string;
  mandalName: string;
}

interface AuthFlowProps {
  mode: 'login' | 'signup';
  locale: Locale;
  villages: AuthVillageOption[];
  nextPath?: string;
  allowDemoQuickLogin?: boolean;
}

const SPEECH_LOCALE_MAP: Record<Locale, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

function speakPrompt(text: string, locale: Locale) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LOCALE_MAP[locale] ?? 'en-IN';
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op when speech synthesis is blocked
  }
}

export function AuthFlow({
  mode,
  locale,
  villages,
  nextPath,
  allowDemoQuickLogin = false,
}: AuthFlowProps) {
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { pushToast } = useToast();

  const totalSteps = mode === 'signup' ? 4 : 2;
  const [step, setStep] = useState(1);

  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpDemoHint, setOtpDemoHint] = useState('');
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [villageId, setVillageId] = useState(villages[0]?.id ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<Locale>(locale);
  const [consentPublicIdentity, setConsentPublicIdentity] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        devCode?: string;
        phone?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? t('otpSendError'));
        return;
      }
      if (data.phone) setPhone(data.phone);
      setOtpDemoHint(data.devCode ?? '');
      pushToast('info', t('otpHint'));
      setStep(2);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code: otpCode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        verified?: boolean;
        phone?: string;
        verificationToken?: string;
        error?: string;
      };
      if (!res.ok || !data.verificationToken) {
        setErrorMsg(data.error ?? t('otpVerifyError'));
        return;
      }
      setVerificationToken(data.verificationToken);
      if (data.phone) setPhone(data.phone);

      if (mode === 'login') {
        await finalizeAuth(data.phone ?? phone, data.verificationToken);
      } else {
        setStep(3);
      }
    } finally {
      setBusy(false);
    }
  }

  async function finalizeAuth(verifiedPhone: string, token: string) {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          phone: verifiedPhone,
          phoneVerificationToken: token,
          fullName: fullName.trim() || undefined,
          email: email.trim() || undefined,
          villageId: villageId || null,
          preferredLanguage,
          consentPublicIdentity,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? t('authFailed'));
        return;
      }
      const target =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
          ? nextPath
          : (data.redirectTo ?? '/my-complaints');
      router.push(target);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoStaffLogin(personaKey: string) {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/demo-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personaKey }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? t('authFailed'));
        return;
      }
      router.push(data.redirectTo ?? '/officer');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-[180px] flex-1">
          <Stepper
            currentStep={step}
            totalSteps={totalSteps}
            label={t('stepProgress', { step, total: totalSteps })}
          />
        </div>
        <Link
          href={mode === 'login' ? '/signup' : '/login'}
          className="text-sm font-medium text-brand underline hover:text-brand-hover"
        >
          {mode === 'login' ? t('switchToSignup') : t('switchToLogin')}
        </Link>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {errorMsg}
        </div>
      ) : null}

      {step === 1 ? (
        <form onSubmit={handleSendOtp} className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-20 flex items-center gap-2 text-ink">
              <Phone className="h-5 w-5 text-brand" aria-hidden="true" />
              <span>{t('stepPhoneTitle')}</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => speakPrompt(`${t('stepPhoneTitle')}. ${t('phoneHint')}`, locale)}
            >
              {t('listenPrompt')}
            </Button>
          </div>

          <Input
            id="auth-phone-input"
            type="tel"
            inputMode="tel"
            required
            label={t('phoneLabel')}
            helperText={t('phoneHint')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t('phonePlaceholder')}
          />

          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t('sendOtpButton')}
          </Button>
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-20 flex items-center gap-2 text-ink">
              <KeyRound className="h-5 w-5 text-brand" aria-hidden="true" />
              <span>{t('stepOtpTitle')}</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => speakPrompt(`${t('stepOtpTitle')}. ${t('otpHint')}`, locale)}
            >
              {t('listenPrompt')}
            </Button>
          </div>

          {otpDemoHint ? (
            <p
              data-testid="auth-otp-demo-hint"
              className="rounded-md border border-accent bg-accent-soft px-4 py-2.5 text-sm font-semibold text-ink tabular-nums"
            >
              {t('otpDemoHint', { code: otpDemoHint })}
            </p>
          ) : null}

          <Input
            id="auth-otp-input"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            label={t('otpLabel')}
            helperText={t('otpHint')}
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            placeholder="123456"
            className="text-center text-xl font-semibold tracking-[0.3em] tabular-nums"
          />

          <div className="flex gap-3">
            <Button variant="secondary" size="lg" onClick={() => setStep(1)} className="flex-1">
              {tCommon('back')}
            </Button>
            <Button type="submit" size="lg" loading={busy} className="flex-[2]">
              {mode === 'login' ? t('verifyAndLogin') : t('verifyOtpButton')}
            </Button>
          </div>
        </form>
      ) : null}

      {mode === 'signup' && step === 3 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-20 flex items-center gap-2 text-ink">
              <UserCheck className="h-5 w-5 text-brand" aria-hidden="true" />
              <span>{t('stepNameTitle')}</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => speakPrompt(t('fullNameLabel'), locale)}
            >
              {t('listenPrompt')}
            </Button>
          </div>

          <Input
            id="auth-fullname-input"
            type="text"
            required
            label={t('fullNameLabel')}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={t('fullNamePlaceholder')}
          />

          <Input
            id="auth-email-input"
            type="email"
            label={t('emailOptionalLabel')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />

          <div className="flex gap-3">
            <Button variant="secondary" size="lg" onClick={() => setStep(2)} className="flex-1">
              {tCommon('back')}
            </Button>
            <Button
              size="lg"
              className="flex-[2]"
              onClick={() => {
                if (fullName.trim().length < 2) {
                  setErrorMsg(t('fullNameError'));
                  return;
                }
                setErrorMsg('');
                setStep(4);
              }}
            >
              {tCommon('next')}
            </Button>
          </div>
        </div>
      ) : null}

      {mode === 'signup' && step === 4 ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="type-20 flex items-center gap-2 text-ink">
              <MapPin className="h-5 w-5 text-brand" aria-hidden="true" />
              <span>{t('stepProfileTitle')}</span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Volume2 className="h-4 w-4" aria-hidden="true" />}
              onClick={() => speakPrompt(`${t('villageLabel')}. ${t('languageLabel')}`, locale)}
            >
              {t('listenPrompt')}
            </Button>
          </div>

          <Select
            id="auth-village-select"
            label={t('villageLabel')}
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
          >
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.mandalName})
              </option>
            ))}
          </Select>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium text-ink">{t('languageLabel')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(['te', 'hi', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setPreferredLanguage(lang)}
                  className={`ds-focus min-h-[48px] rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${
                    preferredLanguage === lang
                      ? 'border-brand bg-brand text-brand-ink'
                      : 'border-line bg-surface text-ink hover:bg-subtle'
                  }`}
                >
                  {lang === 'te' ? 'తెలుగు' : lang === 'hi' ? 'हिन्दी' : 'English'}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-subtle p-4 text-sm text-ink">
            <input
              type="checkbox"
              checked={consentPublicIdentity}
              onChange={(e) => setConsentPublicIdentity(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 rounded accent-brand"
            />
            <span>{t('consentLabel')}</span>
          </label>

          <div className="flex gap-3">
            <Button variant="secondary" size="lg" onClick={() => setStep(3)} className="flex-1">
              {tCommon('back')}
            </Button>
            <Button
              size="lg"
              loading={busy}
              disabled={!verificationToken}
              onClick={() => {
                if (verificationToken) {
                  void finalizeAuth(phone, verificationToken);
                }
              }}
              className="flex-[2]"
            >
              {t('completeSignupButton')}
            </Button>
          </div>
        </div>
      ) : null}

      {allowDemoQuickLogin ? (
        <div className="flex flex-col gap-3 border-t border-line pt-5">
          <p className="type-12 font-semibold uppercase tracking-wider text-muted">
            {t('demoQuickTitle')}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDemoStaffLogin('officer-water-chintalapudi')}
              leftIcon={<Shield className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
              className="h-auto min-h-[48px] justify-start !whitespace-normal py-2.5 text-left"
            >
              {t('demoOfficerWater')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDemoStaffLogin('officer-roads-kothapalle')}
              leftIcon={<Shield className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />}
              className="h-auto min-h-[48px] justify-start !whitespace-normal py-2.5 text-left"
            >
              {t('demoOfficerRoads')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDemoStaffLogin('dept-admin-water')}
              leftIcon={<Building2 className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
              className="h-auto min-h-[48px] justify-start !whitespace-normal py-2.5 text-left"
            >
              {t('demoDeptAdmin')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleDemoStaffLogin('super-admin')}
              leftIcon={<BarChart3 className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
              className="h-auto min-h-[48px] justify-start !whitespace-normal py-2.5 text-left"
            >
              {t('demoSuperAdmin')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

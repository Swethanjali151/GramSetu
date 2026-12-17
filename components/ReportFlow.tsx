'use client';

import {
  CheckCircle2,
  Construction,
  Droplets,
  GraduationCap,
  HeartHandshake,
  Lightbulb,
  MapPin,
  Stethoscope,
  Trash2,
  Wheat,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  FileUploader,
  Input,
  Select,
  Stepper,
  Textarea,
  useToast,
} from '@/components/ui';
import type { Locale } from '@/lib/i18n/locales';

const VoiceInputButton = dynamic(
  () => import('@/components/VoiceInputButton').then((m) => m.VoiceInputButton),
  { ssr: false },
);

export interface VillageOption {
  id: string;
  name: string;
  mandalName: string;
  districtName: string;
}

interface ReportFlowProps {
  locale: Locale;
  villages: VillageOption[];
  currentUser?: {
    id: string;
    fullName: string;
    phone: string;
    villageId: string | null;
    consentPublicIdentity: boolean;
  };
}

interface UploadedBeforePhoto {
  mediaId: string;
  previewUrl: string;
  sizeKb: number;
}

interface CategoryCardDef {
  key: 'road' | 'water' | 'electricity' | 'ration' | 'pension' | 'school' | 'health' | 'other';
  categoryId: string;
  icon: LucideIcon;
}

const CATEGORY_CARDS: CategoryCardDef[] = [
  { key: 'road', categoryId: '30000000-0000-4000-8000-000000000001', icon: Construction },
  { key: 'water', categoryId: '30000000-0000-4000-8000-000000000002', icon: Droplets },
  { key: 'electricity', categoryId: '30000000-0000-4000-8000-000000000004', icon: Zap },
  { key: 'ration', categoryId: '30000000-0000-4000-8000-000000000005', icon: Wheat },
  { key: 'pension', categoryId: '30000000-0000-4000-8000-000000000006', icon: HeartHandshake },
  { key: 'school', categoryId: '30000000-0000-4000-8000-000000000007', icon: GraduationCap },
  { key: 'health', categoryId: '30000000-0000-4000-8000-000000000008', icon: Stethoscope },
  { key: 'other', categoryId: '30000000-0000-4000-8000-000000000003', icon: Lightbulb },
];

interface SubmissionReceipt {
  public_code: string;
  category_name_en: string;
  category_name_te: string;
  category_name_hi: string;
  officer_designation: string;
  deadline_iso: string;
  sla_days: number;
}

export function ReportFlow({ locale, villages, currentUser }: ReportFlowProps) {
  const t = useTranslations('report');
  const tCommon = useTranslations('common');
  const { pushToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [description, setDescription] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    CATEGORY_CARDS[0]!.categoryId,
  );
  const [topCandidateIds, setTopCandidateIds] = useState<string[]>([]);
  const [lowConfidence, setLowConfidence] = useState(false);

  const [villageId, setVillageId] = useState<string>(
    currentUser?.villageId || villages[0]?.id || '',
  );
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsMessage, setGpsMessage] = useState<string>('');
  const [beforePhotos, setBeforePhotos] = useState<UploadedBeforePhoto[]>([]);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [consentPublic, setConsentPublic] = useState(currentUser?.consentPublicIdentity ?? false);
  const [citizenName, setCitizenName] = useState(currentUser?.fullName ?? '');

  const hasVerifiedAccountPhone = Boolean(currentUser?.phone && currentUser.phone.length >= 10);
  const [phoneInput, setPhoneInput] = useState(currentUser?.phone ?? '');
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpDemoHint, setOtpDemoHint] = useState('');
  const [phoneVerificationToken, setPhoneVerificationToken] = useState<string | null>(
    hasVerifiedAccountPhone ? 'session-verified' : null,
  );
  const [duplicateMatches, setDuplicateMatches] = useState<
    Array<{ public_code: string; title: string; supporter_count: number }>
  >([]);
  const [supportedNotice, setSupportedNotice] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);

  async function handleStep1Next() {
    if (description.trim().length < 5) {
      setErrorMsg(t('step1Error'));
      return;
    }
    setErrorMsg('');

    try {
      const res = await fetch('/api/routing/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: description.trim(),
          village_jurisdiction_id: villageId || villages[0]?.id,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          category_id: string;
          needs_confirmation: boolean;
          top_candidates: Array<{ category_id: string }>;
        };
        setSelectedCategoryId(data.category_id);
        setLowConfidence(data.needs_confirmation);
        setTopCandidateIds(data.top_candidates.map((c) => c.category_id));
      }
    } catch {
      // Offline / slow network fallback
    }

    setStep(2);
  }

  function handleGpsCapture() {
    if (!('geolocation' in navigator)) {
      setGpsMessage(t('gpsUnsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setGpsCoords({ lat, lng });
        setGpsMessage(t('gpsCaptured', { lat: String(lat), lng: String(lng) }));
      },
      () => {
        setGpsMessage(t('gpsUnsupported'));
      },
      { enableHighAccuracy: false, timeout: 6000 },
    );
  }

  async function handlePhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    setErrorMsg('');

    const remainingSlots = 4 - beforePhotos.length;
    if (remainingSlots <= 0) {
      setErrorMsg(t('photoMaxError'));
      return;
    }

    const batch = files.slice(0, remainingSlots);
    const { compressImageForSlowNetwork } = await import('@/lib/client/image-compress');
    const uploaded: UploadedBeforePhoto[] = [];

    for (let i = 0; i < batch.length; i++) {
      const file = batch[i]!;
      setUploadProgressPct(Math.round(((i + 0.25) / batch.length) * 100));

      let uploadFile: File = file;
      let fallbackPreview = '';
      let sizeKb = Math.max(1, Math.round(file.size / 1024));

      if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressImageForSlowNetwork(file, 1600, 0.8);
          uploadFile = new File([compressed.blob], `${file.name || 'photo'}.jpg`, {
            type: 'image/jpeg',
          });
          fallbackPreview = compressed.dataUrl;
          sizeKb = compressed.sizeKb;
        } catch {
          uploadFile = file;
        }
      }

      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('kind', 'before');
      fd.append('pendingCount', String(beforePhotos.length + uploaded.length));
      fd.append('locale', locale);

      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        mediaId?: string;
        signedUrl?: string;
        sizeBytes?: number;
        error?: string;
      };

      if (!res.ok || !data.mediaId) {
        setUploadProgressPct(null);
        setErrorMsg(data.error ?? t('photoUploadError'));
        return;
      }

      uploaded.push({
        mediaId: data.mediaId,
        previewUrl: data.signedUrl ?? fallbackPreview,
        sizeKb: data.sizeBytes ? Math.max(1, Math.round(data.sizeBytes / 1024)) : sizeKb,
      });
      setUploadProgressPct(Math.round(((i + 1) / batch.length) * 100));
    }

    setBeforePhotos((prev) => [...prev, ...uploaded].slice(0, 4));
    setUploadProgressPct(null);
    event.target.value = '';
  }

  function handleRemoveBeforePhoto(mediaId: string) {
    setBeforePhotos((prev) => prev.filter((p) => p.mediaId !== mediaId));
  }

  async function handleSendOtp() {
    setErrorMsg('');
    const res = await fetch('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneInput }),
    });
    const data = (await res.json().catch(() => ({}))) as { devCode?: string; error?: string };
    if (!res.ok) {
      setErrorMsg(data.error ?? 'Could not send OTP.');
      return;
    }
    setOtpSent(true);
    setOtpDemoHint(data.devCode ?? '');
  }

  async function handleVerifyOtp() {
    setErrorMsg('');
    const res = await fetch('/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: phoneInput, code: otpInput }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      verified?: boolean;
      verificationToken?: string;
      error?: string;
    };
    if (!res.ok || !data.verified || !data.verificationToken) {
      setErrorMsg(data.error ?? 'OTP verification failed.');
      return;
    }
    setPhoneVerificationToken(data.verificationToken);
  }

  async function handleStep3Next() {
    if (!villageId) {
      setErrorMsg(t('step3Error'));
      return;
    }
    if (!phoneVerificationToken) {
      setErrorMsg(t('otpRequiredError'));
      return;
    }
    setErrorMsg('');

    try {
      const dupRes = await fetch('/api/grievances/check-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          village_jurisdiction_id: villageId,
          category_id: selectedCategoryId,
          description: description.trim(),
        }),
      });
      if (dupRes.ok) {
        const dupData = (await dupRes.json()) as {
          duplicates: Array<{ public_code: string; title: string; supporter_count: number }>;
        };
        setDuplicateMatches(dupData.duplicates);
      }
    } catch {
      setDuplicateMatches([]);
    }

    setStep(4);
  }

  async function handleSupportExisting(publicCode: string) {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/grievances/${encodeURIComponent(publicCode)}/support`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_verification_token: phoneVerificationToken }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        public_code?: string;
        supporter_count?: number;
        error?: string;
      };
      if (!res.ok || !data.public_code) {
        setErrorMsg(data.error ?? t('submitError'));
        return;
      }
      const msg = t('supportedSuccess', {
        code: data.public_code,
        count: data.supporter_count ?? 2,
      });
      setSupportedNotice(msg);
      pushToast('success', msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/grievances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: description.trim(),
          language: locale,
          category_id: selectedCategoryId,
          village_jurisdiction_id: villageId,
          lat: gpsCoords?.lat ?? null,
          lng: gpsCoords?.lng ?? null,
          before_media_ids: beforePhotos.map((p) => p.mediaId),
          consent_public_identity: consentPublic,
          citizen_name: consentPublic && citizenName.trim() ? citizenName.trim() : null,
          phone_verification_token:
            phoneVerificationToken && phoneVerificationToken !== 'session-verified'
              ? phoneVerificationToken
              : undefined,
        }),
      });

      if (!res.ok) {
        setErrorMsg(t('submitError'));
        pushToast('error', t('submitError'));
        return;
      }

      const data = (await res.json()) as SubmissionReceipt;
      setReceipt(data);
      pushToast('success', `${t('successTitle')} (${data.public_code})`);
    } catch {
      setErrorMsg(t('submitError'));
    } finally {
      setSubmitting(false);
    }
  }

  const selectedCard =
    CATEGORY_CARDS.find((c) => c.categoryId === selectedCategoryId) ?? CATEGORY_CARDS[0]!;
  const SelectedIcon = selectedCard.icon;
  const selectedVillage = villages.find((v) => v.id === villageId);

  if (receipt) {
    const formattedDeadline = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
    }).format(new Date(receipt.deadline_iso));

    return (
      <section aria-labelledby="receipt-heading" className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-success-soft text-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id="receipt-heading" className="type-24 text-ink">
            {t('successTitle')}
          </h2>
        </div>

        <dl className="grid grid-cols-1 gap-4 rounded-md border border-line bg-subtle p-4 sm:grid-cols-2">
          <div>
            <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
              {t('successIdLabel')}
            </dt>
            <dd className="type-20 mt-1 text-ink tabular-nums" data-testid="complaint-id">
              {receipt.public_code}
            </dd>
          </div>
          <div>
            <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
              {t('successDeadlineLabel')}
            </dt>
            <dd className="type-18 mt-1 font-semibold text-ink tabular-nums">
              {formattedDeadline}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="type-12 font-semibold uppercase tracking-wider text-muted">
              {t('successOfficerLabel')}
            </dt>
            <dd className="type-16 mt-1 font-medium text-ink">{receipt.officer_designation}</dd>
          </div>
        </dl>

        <div className="rounded-md border border-brand/30 bg-brand-soft p-4">
          <h3 className="type-16 font-semibold text-ink">{t('successNextTitle')}</h3>
          <p className="type-14 mt-1 text-muted">
            {t('successNextBody', {
              slaDays: receipt.sla_days,
              deadline: formattedDeadline,
            })}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/track?code=${encodeURIComponent(receipt.public_code)}`}
            className={buttonClasses('primary', 'lg', 'flex-1')}
          >
            {t('trackThisButton')}
          </Link>
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => {
              setReceipt(null);
              setDescription('');
              setBeforePhotos([]);
              setUploadProgressPct(null);
              setGpsCoords(null);
              setGpsMessage('');
              setStep(1);
            }}
          >
            {t('reportAnotherButton')}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Stepper currentStep={step} totalSteps={4} label={t('stepProgress', { step })} />

      {errorMsg ? (
        <p
          role="alert"
          className="rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {errorMsg}
        </p>
      ) : null}

      {step === 1 ? (
        <section aria-labelledby="step1-heading" className="flex flex-col gap-5">
          <div>
            <h2 id="step1-heading" className="type-20 text-ink">
              {t('step1Title')}
            </h2>
            <p className="type-14 mt-1 text-muted">{t('step1Hint')}</p>
          </div>

          <VoiceInputButton
            locale={locale}
            onTranscript={(spoken) =>
              setDescription((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
            }
          />

          <Textarea
            id="problem-description"
            rows={4}
            label={t('descriptionLabel')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('descriptionPlaceholder')}
          />

          <div className="sticky bottom-16 z-20 -mx-2 bg-surface/95 px-2 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <Button size="lg" className="w-full" onClick={handleStep1Next}>
              {tCommon('next')}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section aria-labelledby="step2-heading" className="flex flex-col gap-5">
          <div>
            <h2 id="step2-heading" className="type-20 text-ink">
              {t('step2Title')}
            </h2>
            <p className="type-14 mt-1 text-muted">
              {lowConfidence ? t('step2LowConfidence') : t('step2Suggested')}
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label={t('step2Label')}
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {CATEGORY_CARDS.map((card) => {
              const Icon = card.icon;
              const isSelected = selectedCategoryId === card.categoryId;
              const isSuggested = topCandidateIds.includes(card.categoryId);

              return (
                <button
                  key={card.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedCategoryId(card.categoryId)}
                  className={`ds-focus flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-md border p-3 text-center transition-colors duration-150 ${
                    isSelected
                      ? 'border-brand bg-brand-soft text-ink'
                      : isSuggested && lowConfidence
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-line bg-surface text-ink hover:bg-subtle'
                  }`}
                >
                  <Icon
                    className={`h-6 w-6 ${isSelected ? 'text-brand' : 'text-muted'}`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium">{t(`categories.${card.key}`)}</span>
                </button>
              );
            })}
          </div>

          <div className="sticky bottom-16 z-20 -mx-2 flex gap-3 bg-surface/95 px-2 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStep(1)}>
              {tCommon('back')}
            </Button>
            <Button size="lg" className="flex-1" onClick={() => setStep(3)}>
              {tCommon('next')}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section aria-labelledby="step3-heading" className="flex flex-col gap-5">
          <h2 id="step3-heading" className="type-20 text-ink">
            {t('step3Title')}
          </h2>

          <Select
            id="village-select"
            label={t('villageLabel')}
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
          >
            <option value="">{t('villagePlaceholder')}</option>
            {villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} — {v.mandalName}
              </option>
            ))}
          </Select>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-ink">{t('gpsLabel')}</span>
            <Button
              variant="secondary"
              onClick={handleGpsCapture}
              leftIcon={<MapPin className="h-4 w-4 text-brand" aria-hidden="true" />}
              className="w-full justify-start"
            >
              {t('gpsButton')}
            </Button>
            {gpsMessage ? (
              <p aria-live="polite" className="text-sm text-muted">
                {gpsMessage}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-3">
            <FileUploader
              id="photo-upload"
              label={t('photoLabel')}
              buttonLabel={t('photoLabel')}
              helperText={t('photoOptionalHint')}
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              multiple
              disabled={beforePhotos.length >= 4 || uploadProgressPct !== null}
              progressPct={uploadProgressPct}
              onChange={handlePhotoChange}
            />

            {beforePhotos.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {beforePhotos.map((p, idx) => (
                  <Card key={p.mediaId} padding="none" className="overflow-hidden p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.previewUrl}
                      alt={`${t('photoSaved', { sizeKb: p.sizeKb })} ${idx + 1}`}
                      className="aspect-square w-full rounded-sm object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-xs text-muted tabular-nums">{p.sizeKb} KB</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveBeforePhoto(p.mediaId)}
                        className="ds-focus inline-flex min-h-[32px] items-center gap-1 rounded-sm bg-danger-soft px-2 py-1 text-xs font-medium text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('photoRemove')}</span>
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : null}
          </div>

          {hasVerifiedAccountPhone ? (
            <div
              className="flex items-center gap-2 rounded-md border border-success/30 bg-success-soft px-4 py-3 text-sm font-medium text-success"
              data-testid="otp-verified-badge"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t('otpVerified')} ({currentUser?.phone})
              </span>
            </div>
          ) : (
            <Card padding="sm" className="flex flex-col gap-3 bg-subtle">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    id="citizen-phone"
                    type="tel"
                    label={t('phoneLabel')}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder={t('phonePlaceholder')}
                    disabled={Boolean(phoneVerificationToken)}
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={handleSendOtp}
                  disabled={Boolean(phoneVerificationToken)}
                >
                  {t('sendOtpButton')}
                </Button>
              </div>

              {otpSent && !phoneVerificationToken ? (
                <div className="flex flex-col gap-2">
                  {otpDemoHint ? (
                    <p
                      className="text-sm font-semibold text-brand tabular-nums"
                      data-testid="otp-demo-hint"
                    >
                      {t('otpDemoHint', { code: otpDemoHint })}
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input
                        id="citizen-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        label={t('otpLabel')}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                      />
                    </div>
                    <Button onClick={handleVerifyOtp}>{t('verifyOtpButton')}</Button>
                  </div>
                </div>
              ) : null}

              {phoneVerificationToken ? (
                <p
                  className="flex items-center gap-2 text-sm font-semibold text-success"
                  data-testid="otp-verified-badge"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t('otpVerified')}</span>
                </p>
              ) : null}
            </Card>
          )}

          <div className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-4">
            <label className="flex cursor-pointer items-start gap-3 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={consentPublic}
                onChange={(e) => setConsentPublic(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded accent-brand"
              />
              <span>{t('consentLabel')}</span>
            </label>

            {consentPublic ? (
              <Input
                id="citizen-name"
                type="text"
                label={t('nameLabel')}
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                placeholder={t('namePlaceholder')}
              />
            ) : null}
          </div>

          <div className="sticky bottom-16 z-20 -mx-2 flex gap-3 bg-surface/95 px-2 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStep(2)}>
              {tCommon('back')}
            </Button>
            <Button size="lg" className="flex-1" onClick={handleStep3Next}>
              {tCommon('next')}
            </Button>
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <section aria-labelledby="step4-heading" className="flex flex-col gap-5">
          <h2 id="step4-heading" className="type-20 text-ink">
            {t('step4Title')}
          </h2>

          {duplicateMatches.length > 0 ? (
            <Card padding="sm" className="flex flex-col gap-3 border-accent bg-accent-soft">
              <p className="text-sm font-semibold text-ink">{t('duplicateTitle')}</p>
              <p className="text-sm text-muted">{t('duplicateHint')}</p>
              {duplicateMatches.map((dup) => (
                <div
                  key={dup.public_code}
                  className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3"
                >
                  <p className="text-sm font-semibold text-ink">
                    {dup.public_code} — {dup.title}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => handleSupportExisting(dup.public_code)}
                  >
                    {t('supportExistingButton', { count: dup.supporter_count })}
                  </Button>
                </div>
              ))}
              {supportedNotice ? (
                <div className="flex flex-col gap-1.5 rounded-md bg-brand-soft p-3 text-sm font-medium text-ink">
                  <p>{supportedNotice}</p>
                  <Link
                    href={`/track?code=${encodeURIComponent(duplicateMatches[0]!.public_code)}`}
                    className="font-semibold text-brand underline"
                  >
                    {t('trackThisButton')}
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}

          <dl className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('reviewCategory')}
              </dt>
              <dd className="mt-1 flex items-center gap-2 text-base font-semibold text-ink">
                <SelectedIcon className="h-5 w-5 text-brand" aria-hidden="true" />
                <span>{t(`categories.${selectedCard.key}`)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('reviewVillage')}
              </dt>
              <dd className="mt-1 text-base font-medium text-ink">
                {selectedVillage?.name ?? ''} ({selectedVillage?.mandalName ?? ''})
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t('reviewDescription')}
              </dt>
              <dd className="mt-1 text-base text-ink">{description}</dd>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge tone={consentPublic ? 'brand' : 'neutral'}>
                {consentPublic ? t('reviewPrivacyPublic') : t('reviewPrivacyPrivate')}
              </Badge>
              {beforePhotos.length > 0 ? (
                <Badge tone="info">{beforePhotos.length} photos attached</Badge>
              ) : null}
            </div>
          </dl>

          <div className="sticky bottom-16 z-20 -mx-2 flex gap-3 bg-surface/95 px-2 py-3 backdrop-blur-sm sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <Button
              variant="secondary"
              size="lg"
              disabled={submitting}
              className="flex-1"
              onClick={() => setStep(3)}
            >
              {tCommon('back')}
            </Button>
            <Button size="lg" loading={submitting} className="flex-[2]" onClick={handleSubmit}>
              {submitting ? t('submitting') : tCommon('submit')}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

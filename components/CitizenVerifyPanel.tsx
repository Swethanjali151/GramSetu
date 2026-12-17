'use client';

import { CheckCircle2, RotateCcw, ThumbsUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Card, FileUploader, Textarea, useToast } from '@/components/ui';
import type { Locale } from '@/lib/i18n/locales';

interface CitizenVerifyPanelProps {
  publicCode: string;
  locale: Locale;
}

export function CitizenVerifyPanel({ publicCode, locale }: CitizenVerifyPanelProps) {
  const t = useTranslations('verification');
  const router = useRouter();
  const { pushToast } = useToast();

  const [showReopenForm, setShowReopenForm] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenMediaId, setReopenMediaId] = useState<string | null>(null);
  const [reopenPhotoPreview, setReopenPhotoPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploadingPhoto(true);
    try {
      const { compressImageForSlowNetwork } = await import('@/lib/client/image-compress');
      const compressed = await compressImageForSlowNetwork(file, 1600, 0.8);
      const fd = new FormData();
      fd.append('file', new File([compressed.blob], 'reopen.jpg', { type: 'image/jpeg' }));
      fd.append('kind', 'before');
      fd.append('locale', locale);

      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        mediaId?: string;
        signedUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaId) {
        setErrorMsg(data.error ?? t('uploadFailed'));
        return;
      }
      setReopenMediaId(data.mediaId);
      setReopenPhotoPreview(data.signedUrl ?? compressed.dataUrl);
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function submitDecision(decision: 'confirm' | 'reopen') {
    setErrorMsg('');
    setMessage('');
    if (decision === 'reopen' && reopenReason.trim().length < 3) {
      setErrorMsg(t('reasonRequired'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/grievances/${encodeURIComponent(publicCode)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reason: decision === 'reopen' ? reopenReason.trim() : undefined,
          reopenMediaId: decision === 'reopen' ? reopenMediaId : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? t('verifyFailed'));
        return;
      }
      const msg = decision === 'confirm' ? t('confirmedSuccess') : t('reopenedSuccess');
      setMessage(msg);
      pushToast('success', `${publicCode} — ${t('verifyHeading')}`);
      setShowReopenForm(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card
      padding="lg"
      aria-labelledby="citizen-verify-heading"
      className="flex flex-col gap-4 border-brand"
      data-testid="citizen-verify-panel"
    >
      <div>
        <h2 id="citizen-verify-heading" className="type-20 flex items-center gap-2 text-ink">
          <CheckCircle2 className="h-5 w-5 text-brand" aria-hidden="true" />
          <span>{t('heading')}</span>
        </h2>
        <p className="type-14 mt-1 text-muted">{t('subtitle')}</p>
      </div>

      {errorMsg ? (
        <p
          role="alert"
          className="rounded-md border border-danger bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {errorMsg}
        </p>
      ) : null}

      {message ? (
        <p
          role="status"
          className="rounded-md border border-success/40 bg-success-soft px-4 py-3 text-sm font-medium text-success"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          size="lg"
          loading={submitting}
          className="flex-1"
          leftIcon={<ThumbsUp className="h-4 w-4" aria-hidden="true" />}
          onClick={() => void submitDecision('confirm')}
        >
          {t('confirmButton')}
        </Button>

        <Button
          variant="secondary"
          size="lg"
          disabled={submitting}
          className="flex-1 border-accent text-accent"
          leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setShowReopenForm((v) => !v)}
        >
          {t('reopenButton')}
        </Button>
      </div>

      {showReopenForm ? (
        <div className="flex flex-col gap-4 rounded-md border border-line bg-subtle p-4">
          <Textarea
            id="reopen-reason-input"
            rows={3}
            label={t('reasonLabel')}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder={t('reasonPlaceholder')}
          />

          <FileUploader
            id="reopen-photo-input"
            label={t('optionalPhotoLabel')}
            buttonLabel={uploadingPhoto ? t('uploading') : t('optionalPhotoLabel')}
            accept="image/jpeg,image/png,image/webp"
            disabled={uploadingPhoto}
            onChange={handlePhotoUpload}
          />

          {reopenPhotoPreview ? (
            <div className="w-28 overflow-hidden rounded-sm border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={reopenPhotoPreview}
                alt={t('optionalPhotoLabel')}
                className="aspect-square w-full object-cover"
              />
            </div>
          ) : null}

          <Button
            variant="danger"
            size="lg"
            loading={submitting}
            disabled={uploadingPhoto}
            onClick={() => void submitDecision('reopen')}
          >
            {t('submitReopenButton')}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

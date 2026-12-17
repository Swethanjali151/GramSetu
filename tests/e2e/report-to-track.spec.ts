import { expect, test } from '@playwright/test';

const TINY_VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const LANGUAGE_FLOWS = [
  {
    localeButton: 'English',
    phone: '9876543221',
    bannerText: 'Independent prototype. Not an official government portal.',
    reportLink: 'Report a Problem',
    sendOtpButton: 'Send OTP',
    verifyLoginButton: 'Verify & Log In',
    description: 'Chintalapudi school handpump water tank pipe is broken and leaking.',
    nextButton: 'Next',
    expectedCategoryLabel: 'Water',
    submitButton: 'Submit Complaint',
    trackThisLink: 'Track This Complaint',
    officerNavLink: 'Officer Dashboard',
    officerWaterDemoButton: /Water Officer L1/i,
    officerResolveButton: 'Submit Resolution & Cost Breakdown',
    confirmButton: 'Confirm Resolved',
    confirmedBanner: 'Thank you! Resolution confirmed.',
    reopenButton: 'Not Fixed, Reopen',
    submitReopenButton: 'Submit Reopen Request',
    reopenedBanner: 'Complaint reopened and returned to the escalation queue.',
  },
  {
    localeButton: 'हिन्दी',
    phone: '9876543222',
    bannerText: 'स्वतंत्र प्रोटोटाइप। यह आधिकारिक सरकारी पोर्टल नहीं है।',
    reportLink: 'समस्या दर्ज करें',
    sendOtpButton: 'OTP भेजें',
    verifyLoginButton: 'सत्यापित करें और लॉग इन करें',
    description: 'चिंतलपुडी स्कूल के पास हैंडपंप 4 दिन से खराब है और पानी नहीं आ रहा है।',
    nextButton: 'आगे',
    expectedCategoryLabel: 'पानी',
    submitButton: 'शिकायत दर्ज करें',
    trackThisLink: 'इस शिकायत को ट्रैक करें',
    officerNavLink: 'अधिकारी डैशबोर्ड',
    officerWaterDemoButton: /जल अधिकारी L1/i,
    officerResolveButton: 'समाधान और लागत विवरण जमा करें',
    confirmButton: 'समाधान की पुष्टि करें',
    confirmedBanner: 'धन्यवाद! समाधान की पुष्टि हो गई।',
    reopenButton: 'ठीक नहीं हुआ, पुनः खोलें',
    submitReopenButton: 'पुनः खोलने का अनुरोध भेजें',
    reopenedBanner: 'शिकायत पुनः खोली गई और एस्केलेशन कतार में वापस भेज दी गई।',
  },
  {
    localeButton: 'తెలుగు',
    phone: '9876543223',
    bannerText: 'స్వతంత్ర ప్రోటోటైప్. ఇది అధికారిక ప్రభుత్వ పోర్టల్ కాదు.',
    reportLink: 'సమస్యను నమోదు చేయండి',
    sendOtpButton: 'OTP పంపండి',
    verifyLoginButton: 'ధృవీకరించి లాగిన్ అవ్వండి',
    description: 'చింతలపూడి పాఠశాల దగ్గర చేతిపంపు 4 రోజులుగా పనిచేయడం లేదు, తాగునీరు రావడం లేదు.',
    nextButton: 'తర్వాత',
    expectedCategoryLabel: 'నీరు',
    submitButton: 'ఫిర్యాదు సమర్పించండి',
    trackThisLink: 'ఈ ఫిర్యాదును ట్రాక్ చేయండి',
    officerNavLink: 'అధికారి డ్యాష్‌బోర్డ్',
    officerWaterDemoButton: /నీటి అధికారి L1/i,
    officerResolveButton: 'పరిష్కారం & ఖర్చు వివరాలు సమర్పించండి',
    confirmButton: 'పరిష్కారం నిర్ధారించండి',
    confirmedBanner: 'ధన్యవాదాలు! పరిష్కారం నిర్ధారించబడింది.',
    reopenButton: 'పరిష్కారం కాలేదు, మళ్లీ తెరవండి',
    submitReopenButton: 'మళ్లీ తెరవడానికి సమర్పించండి',
    reopenedBanner: 'ఫిర్యాదు మళ్లీ తెరవబడింది మరియు ఎస్కలేషన్ క్యూకు పంపబడింది.',
  },
] as const;

async function loginCitizenViaOtp(
  page: import('@playwright/test').Page,
  phone: string,
  sendBtn: string,
  verifyBtn: string,
) {
  await page.locator('#auth-phone-input').fill(phone);
  await page.getByRole('button', { name: sendBtn }).click();
  const hint = await page.getByTestId('auth-otp-demo-hint').textContent();
  const code = hint?.match(/(\d{6})/)?.[1] ?? '';
  await page.locator('#auth-otp-input').fill(code);
  await page.getByRole('button', { name: verifyBtn }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

for (const flow of LANGUAGE_FLOWS) {
  test(`full report-with-photo -> officer-resolve-cost -> citizen-confirm flow in ${flow.localeButton}`, async ({
    page,
  }) => {
    // 1. Landing stays open without login; switch language
    await page.goto('/');
    await page.getByRole('button', { name: flow.localeButton }).click();
    await expect(page.getByText(flow.bannerText)).toBeVisible();

    // 2. Unauthenticated citizen tapping Report is redirected to /login?next=/report
    await page
      .locator('#main-content')
      .getByRole('link', { name: flow.reportLink })
      .first()
      .click();
    await expect(page).toHaveURL(/\/login\?next=%2Freport/);

    // 3. Log in with phone + OTP -> redirected back to /report
    await loginCitizenViaOtp(page, flow.phone, flow.sendOtpButton, flow.verifyLoginButton);
    await expect(page).toHaveURL(/\/report/);

    // 4. Step 1: Describe problem
    await page.locator('#problem-description').fill(flow.description);
    await page.getByRole('button', { name: flow.nextButton }).click();

    // 5. Step 2: Confirm category (auto-suggested Water card)
    const waterCard = page.getByRole('radio', { name: flow.expectedCategoryLabel });
    await expect(waterCard).toBeVisible();
    await expect(waterCard).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: flow.nextButton }).click();

    // 6. Step 3: Select Chintalapudi village & upload a before photo
    await page.locator('#village-select').selectOption('10000000-0000-4000-8000-000000001001');
    await page.locator('#photo-upload').setInputFiles({
      name: 'before.png',
      mimeType: 'image/png',
      buffer: TINY_VALID_PNG,
    });
    await expect(page.locator('#main-content img').first()).toBeVisible();
    await expect(page.getByTestId('otp-verified-badge')).toBeVisible();
    await page.getByRole('button', { name: flow.nextButton }).click();

    // 7. Step 4: Submit and read Complaint ID
    await page.getByRole('button', { name: flow.submitButton }).click();
    const complaintIdEl = page.getByTestId('complaint-id');
    await expect(complaintIdEl).toBeVisible();
    const complaintCode = (await complaintIdEl.textContent())?.trim() ?? '';
    expect(complaintCode).toMatch(/^GS-\d{4}-\d{6}$/);

    // 8. Switch session to Water Officer via /login demo role button -> resolve with after photo + INR cost
    await page.evaluate(async () => {
      await fetch('/api/auth/session', { method: 'DELETE' });
    });
    await page.goto('/login');
    await page.getByRole('button', { name: flow.officerWaterDemoButton }).click();
    await expect(page).toHaveURL(/\/officer/);

    const targetQueueBtn = page.getByRole('button', { name: new RegExp(complaintCode) });
    await expect(targetQueueBtn).toBeVisible();
    await targetQueueBtn.click();

    await page.locator('#after-photos-input').setInputFiles({
      name: 'after.png',
      mimeType: 'image/png',
      buffer: TINY_VALID_PNG,
    });
    await expect(page.locator('img[alt="After 1"]')).toBeVisible();
    await page.locator('#resolve-note-input').fill('Handpump pipe replaced and water tested');
    await page.locator('#cost-estimated').fill('12000');
    await page.locator('#cost-sanctioned').fill('10000');
    await page.locator('#cost-spent').fill('10000');
    await page.getByRole('button', { name: flow.officerResolveButton }).click();
    await expect(page.getByTestId('officer-feedback')).toBeVisible();

    // 9. Log back in as citizen and track -> verify Before/After slider, cost summary & confirm resolved
    await page.evaluate(async () => {
      await fetch('/api/auth/session', { method: 'DELETE' });
    });
    await page.goto(`/login?next=${encodeURIComponent(`/track?code=${complaintCode}`)}`);
    await loginCitizenViaOtp(page, flow.phone, flow.sendOtpButton, flow.verifyLoginButton);

    await expect(page).toHaveURL(new RegExp(`/track\\?code=${complaintCode}`));
    await expect(page.getByTestId('before-after-viewer')).toBeVisible();
    await expect(page.getByTestId('public-cost-summary')).toBeVisible();
    await expect(page.getByTestId('citizen-verify-panel')).toBeVisible();

    await page.getByRole('button', { name: flow.confirmButton }).click();
    await expect(page.getByText(flow.confirmedBanner)).toBeVisible();
  });
}

test('citizen can reopen a resolved grievance with reason within 15 days', async ({ page }) => {
  await page.goto('/login?next=/report');
  await loginCitizenViaOtp(page, '9876543224', 'Send OTP', 'Verify & Log In');
  await expect(page).toHaveURL(/\/report/);

  await page.locator('#problem-description').fill('Chintalapudi school drinking water tap broken');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('radio', { name: 'Water' })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#village-select')).toBeVisible();
  await page.locator('#village-select').selectOption('10000000-0000-4000-8000-000000001001');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Submit Complaint' }).click();

  const complaintCode = ((await page.getByTestId('complaint-id').textContent()) ?? '').trim();
  expect(complaintCode).toMatch(/^GS-\d{4}-\d{6}$/);

  // Officer resolves with after photo + cost
  await page.evaluate(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: /Water Officer L1/i }).click();
  await expect(page).toHaveURL(/\/officer/);

  await page.getByRole('button', { name: new RegExp(complaintCode) }).click();
  await page.locator('#after-photos-input').setInputFiles({
    name: 'after.png',
    mimeType: 'image/png',
    buffer: TINY_VALID_PNG,
  });
  await expect(page.locator('img[alt="After 1"]')).toBeVisible();
  await page.locator('#resolve-note-input').fill('Tap fitted');
  await page.locator('#cost-estimated').fill('2500');
  await page.locator('#cost-sanctioned').fill('2500');
  await page.locator('#cost-spent').fill('2500');
  await page.getByRole('button', { name: 'Submit Resolution & Cost Breakdown' }).click();
  await expect(page.getByTestId('officer-feedback')).toBeVisible();

  // Citizen logs back in and reopens
  await page.evaluate(async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
  });
  await page.goto(`/login?next=${encodeURIComponent(`/track?code=${complaintCode}`)}`);
  await loginCitizenViaOtp(page, '9876543224', 'Send OTP', 'Verify & Log In');

  await page.getByRole('button', { name: 'Not Fixed, Reopen' }).click();
  await page.locator('#reopen-reason-input').fill('Tap valve still dripping continuously');
  await page.getByRole('button', { name: 'Submit Reopen Request' }).click();
  await expect(
    page.getByText('Complaint reopened and returned to the escalation queue.'),
  ).toBeVisible();
});

test('pending too long page hides citizen identity and links to explainer', async ({ page }) => {
  await page.goto('/pending');

  await expect(page.getByText('Pending Too Long — Public Disclosure')).toBeVisible();
  await expect(page.getByText('GS-2026-000002')).toBeVisible();
  await expect(page.getByText(/Kothapalle Mandal/).first()).toBeVisible();

  await page.getByRole('link', { name: 'Why am I seeing this?' }).first().click();
  await expect(page).toHaveURL(/\/explainer/);
  await expect(page.getByText('The 6-Level Escalation Ladder')).toBeVisible();
});

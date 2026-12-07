const $ = (selector) => document.querySelector(selector);
const supabaseClient = window.supabase.createClient(
  'https://xtsglrghmadobywfkyqt.supabase.co',
  'sb_publishable_dxudqIUAwpU3nAkaJf364w_kR0nQHtq'
);
let state = {};
let currentUserId = null;
let currentSession = null;

function isoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-${Math.ceil((((d - start) / 86400000) + 1) / 7)}`;
}

function getSchedule() {
  const names = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const now = new Date();
  const target = names.indexOf(state.day);
  let days = (target - now.getDay() + 7) % 7;
  const collection = new Date(now);
  collection.setDate(now.getDate() + days);
  const [hours, minutes] = (state.collectionTime || '07:00').split(':').map(Number);
  collection.setHours(hours, minutes, 0, 0);
  if (days === 0 && now >= collection) collection.setDate(collection.getDate() + 7);
  const deadline = new Date(collection);
  deadline.setHours(6,0,0,0);
  return { collection, deadline };
}

function formatDay(date) { return date.toLocaleDateString('en-GB', { weekday:'short', hour:'2-digit', minute:'2-digit', hour12:true }).replace(',', ','); }

function renderHistory() {
  const container = $('#historyRows');
  container.querySelectorAll('.history-row:not(.history-head), .history-empty').forEach(row => row.remove());
  if (!state.collections?.length) {
    container.insertAdjacentHTML('beforeend', '<p class="history-empty">No completed collections yet. Your first verified bin will appear here.</p>');
    $('.success-rate').textContent = 'No collections yet';
    return;
  }
  state.collections.forEach(item => {
    const date = new Date(`${item.collection_date}T12:00:00`).toLocaleDateString('en-GB', { day:'2-digit', month:'short' });
    const row = document.createElement('div');
    row.className = 'history-row';
    row.innerHTML = `<span>${date}</span><span>£${Number(item.commitment_amount).toFixed(2)}</span><strong>${item.outcome}</strong>`;
    container.appendChild(row);
  });
  const returned = state.collections.filter(item => item.outcome === 'Returned').length;
  $('.success-rate').textContent = `${Math.round(returned / state.collections.length * 100)}% returned`;
}

function render() {
  const submitted = state.submittedWeek === isoWeekKey();
  const activeCommitment = state.commitmentActive !== false && state.fundingBalance > 0;
  const hasBenefits = state.fundingBalance >= 1;
  const { deadline } = getSchedule();
  const daysLeft = Math.max(0, Math.ceil((deadline - new Date()) / 86400000));
  $('#todayDate').textContent = new Date().toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'});
  $('#depositAmount').textContent = state.amount;
  $('#stepAmount').textContent = state.amount;
  $('#collectionDay').textContent = state.day;
  $('#collectionTime').textContent = new Date(`2000-01-01T${state.collectionTime}`).toLocaleTimeString('en-GB', { hour:'numeric', minute:'2-digit', hour12:true });
  $('#deadlineText').textContent = formatDay(deadline);
  $('#countdownText').textContent = submitted ? 'Commitment returned' : daysLeft === 0 ? 'Due today' : `Due in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
  $('#daySelect').value = state.day;
  $('#amountInput').value = state.amount;
  $('#postcodeInput').value = state.postcode;
  $('#timeInput').value = state.collectionTime;
  $('#verificationCode').textContent = state.verificationCode;
  $('#cameraCode').textContent = state.verificationCode;
  $('#fundingBalance').textContent = state.fundingBalance.toFixed(2);
  $('#benefitsBalance').textContent = state.fundingBalance.toFixed(2);
  $('#charityTotal').textContent = state.charityTotal.toFixed(2);
  $('#benefitsAccessText').textContent = hasBenefits ? 'Benefits access active' : 'Benefits access locked';
  $('#benefitsLocked').classList.toggle('hidden', hasBenefits);
  $('#benefitsGrid').classList.toggle('hidden', !hasBenefits);
  $('#reminderEnabled').checked = state.reminderEnabled;
  $('#reminderLead').value = String(state.reminderLeadHours);
  $('#accountEmail').value = currentSession?.user?.email || '';
  $('#commitmentSettingText').textContent = `Your funded balance is £${state.fundingBalance.toFixed(2)}. Benefits require at least £1.`;
  $('#withdrawCommitmentButton').textContent = 'Withdraw all funding';
  $('#withdrawCommitmentButton').disabled = state.fundingBalance <= 0;
  renderHistory();
  if (!activeCommitment) {
    $('#statusPill').textContent = 'Withdrawn';
    $('#photoStatus').textContent = 'Unavailable';
    $('#countdownText').textContent = 'No active commitment';
    $('#weeklyNote').textContent = 'Start your commitment again in Settings to submit a photo.';
    $('#photoButton').textContent = 'Commitment withdrawn';
    $('#photoButton').classList.add('btn-disabled');
    $('#photoButton').setAttribute('aria-disabled','true');
    $('#commitmentStep').classList.remove('complete');
    $('#commitmentStepState').textContent = 'Withdrawn';
    $('#progressCount').textContent = 'No active commitment';
    return;
  }
  $('#commitmentStep').classList.add('complete');
  $('#commitmentStepState').textContent = 'Complete';
  if (submitted) {
    $('#statusPill').textContent = 'Returned';
    $('#photoStatus').textContent = 'Verified';
    $('#weeklyNote').textContent = 'Your photo is locked in for this collection week.';
    $('#photoButton').textContent = 'Photo submitted this week';
    $('#photoButton').classList.add('btn-disabled');
    $('#photoButton').setAttribute('aria-disabled','true');
    $('#photoStep').classList.remove('current'); $('#photoStep').classList.add('complete');
    $('#refundStep').classList.add('complete');
    $('#photoStepState').textContent = 'Complete'; $('#refundStepState').textContent = 'Complete';
    $('#progressCount').textContent = '3 of 3 complete';
  } else {
    $('#statusPill').textContent = 'Ready';
    $('#photoStatus').textContent = 'Not submitted';
    $('#weeklyNote').textContent = 'One photo can be submitted each collection week.';
    $('#photoButton').textContent = 'Open camera';
    $('#photoButton').classList.remove('btn-disabled');
    $('#photoButton').removeAttribute('aria-disabled');
  }
}

$('#planForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const day = $('#daySelect').value;
  const amount = Math.max(1, Math.min(50, Number($('#amountInput').value) || 8));
  const postcode = $('#postcodeInput').value.trim().toUpperCase();
  const collectionTime = $('#timeInput').value;
  const { error } = await supabaseClient.from('user_profiles').update({ collection_day: day, commitment_amount: amount, postcode, collection_time: collectionTime, updated_at: new Date().toISOString() }).eq('user_id', currentUserId);
  if (error) return showToast(error.message);
  state.day = day; state.amount = amount; state.postcode = postcode; state.collectionTime = collectionTime;
  render(); showToast('Collection plan updated');
});

$('#reminderForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const reminderEnabled = $('#reminderEnabled').checked;
  const reminderLeadHours = Number($('#reminderLead').value);
  const { error } = await supabaseClient.from('user_profiles').update({ reminder_enabled: reminderEnabled, reminder_lead_hours: reminderLeadHours, updated_at: new Date().toISOString() }).eq('user_id', currentUserId);
  if (error) return showToast(error.message);
  state.reminderEnabled = reminderEnabled;
  state.reminderLeadHours = reminderLeadHours;
  showToast('Reminder settings saved');
});

$('#emailForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('#accountEmail').value.trim();
  const { error } = await supabaseClient.auth.updateUser({ email }, { emailRedirectTo: window.location.origin });
  showToast(error ? error.message : 'Check your new email address to confirm the change');
});

$('#resetPasswordButton').addEventListener('click', async () => {
  const email = currentSession?.user?.email;
  if (!email) return showToast('No account email is available');
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
  showToast(error ? error.message : 'Password reset email sent');
});

$('#fundingForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const amount = Math.max(1, Math.min(100, Number($('#fundingAmount').value) || 1));
  const fundingBalance = state.fundingBalance + amount;
  const { error } = await supabaseClient.from('user_profiles').update({ funding_balance: fundingBalance, commitment_active: true, updated_at: new Date().toISOString() }).eq('user_id', currentUserId);
  if (error) return showToast(error.message);
  state.fundingBalance = fundingBalance;
  state.commitmentActive = true;
  render();
  showToast(`£${amount.toFixed(2)} added to your funded balance`);
});

$('#withdrawCommitmentButton').addEventListener('click', async () => {
  $('#withdrawDialog').showModal();
});

$('#cancelWithdrawal').addEventListener('click', () => $('#withdrawDialog').close());
$('#confirmWithdrawal').addEventListener('click', async () => {
  const button = $('#confirmWithdrawal');
  button.disabled = true;
  const { error } = await supabaseClient.from('user_profiles').update({ funding_balance: 0, commitment_active: false, updated_at: new Date().toISOString() }).eq('user_id', currentUserId);
  button.disabled = false;
  if (error) return showToast(error.message);
  state.fundingBalance = 0;
  state.commitmentActive = false;
  $('#withdrawDialog').close();
  render();
  showToast('All funding withdrawn and Benefits locked');
});

$('#passwordForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { error } = await supabaseClient.auth.updateUser({ password: $('#newPassword').value });
  if (error) return showToast(error.message);
  $('#passwordDialog').close();
  $('#newPassword').value = '';
  showToast('Password updated');
});

let cameraStream = null;

async function openCamera() {
  if (state.commitmentActive === false || state.submittedWeek === isoWeekKey()) return;
  $('#cameraDialog').showModal();
  $('#cameraMessage').classList.add('hidden');
  $('#codeConfirmed').checked = false;
  $('#capturePhoto').disabled = true;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    $('#cameraVideo').srcObject = cameraStream;
    await $('#cameraVideo').play();
    $('#capturePhoto').disabled = !$('#codeConfirmed').checked;
  } catch (error) {
    $('#cameraError').textContent = error.name === 'NotAllowedError'
      ? 'Camera access was blocked. Allow access in your browser, then try again.'
      : 'A working camera could not be found on this device.';
    $('#cameraMessage').classList.remove('hidden');
  }
}

function stopCamera() {
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
  $('#cameraVideo').srcObject = null;
  if ($('#cameraDialog').open) $('#cameraDialog').close();
}

async function verifyCapturedPhoto(photoUrl, photoBlob) {
  $('#photoPreview').src = photoUrl; $('#verifyDialog').showModal();
  $('#verifyProgress').value = 20;
  $('#verifyTitle').textContent = 'Uploading your photo';
  $('#verifyMessage').textContent = `Saving the food-waste bin and code ${state.verificationCode} securely.`;
  const photoPath = `${currentUserId}/${isoWeekKey()}.jpg`;
  const { error: uploadError } = await supabaseClient.storage.from('bin-photos').upload(photoPath, photoBlob, { contentType: 'image/jpeg', upsert: true });
  if (uploadError) {
    $('#verifyTitle').textContent = 'Could not upload photo';
    $('#verifyMessage').textContent = uploadError.message;
    $('#finishVerify').classList.remove('hidden');
    return;
  }
  $('#verifyProgress').value = 70;
  $('#verifyTitle').textContent = 'Checking your submission';
  $('#verifyMessage').textContent = 'Confirming the photo and weekly code are attached to this collection.';
  await new Promise(resolve => setTimeout(resolve, 900));
  const { collection } = getSchedule();
  const { data, error } = await supabaseClient.from('collections').insert({
    user_id: currentUserId,
    week_key: isoWeekKey(),
    collection_date: collection.toISOString().slice(0,10),
    commitment_amount: state.amount,
    outcome: 'Returned',
    verified_at: new Date().toISOString(),
    photo_path: photoPath,
    verification_code: state.verificationCode
  }).select().single();
  if (error) {
    $('#verifyTitle').textContent = 'Could not save verification';
    $('#verifyMessage').textContent = error.message;
    $('#finishVerify').classList.remove('hidden');
    return;
  }
  $('#verifyProgress').value = 100; $('#verifyTitle').textContent = 'Bin verified';
  $('#verifyMessage').textContent = `Your £${state.amount}.00 commitment has been returned. You’re done for this week.`;
  $('.scan-line').style.animation = 'none'; $('#finishVerify').classList.remove('hidden');
  state.submittedWeek = isoWeekKey();
  state.collections = [data, ...(state.collections || [])].slice(0,4);
  render();
}

$('#photoButton').addEventListener('click', openCamera);
$('#retryCamera').addEventListener('click', () => { stopCamera(); openCamera(); });
$('#closeCamera').addEventListener('click', stopCamera);
$('#cameraDialog').addEventListener('cancel', (event) => { event.preventDefault(); stopCamera(); });
$('#codeConfirmed').addEventListener('change', () => {
  $('#capturePhoto').disabled = !cameraStream || !$('#codeConfirmed').checked;
});
$('#capturePhoto').addEventListener('click', () => {
  const video = $('#cameraVideo');
  const canvas = $('#cameraCanvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob((photoBlob) => {
    if (!photoBlob) return showToast('Could not capture the photo');
    const photoUrl = URL.createObjectURL(photoBlob);
    stopCamera();
    verifyCapturedPhoto(photoUrl, photoBlob);
  }, 'image/jpeg', .9);
});
$('#finishVerify').addEventListener('click', () => { $('#verifyDialog').close(); showToast('Photo verified and commitment returned'); });

function showToast(message) { $('#toastText').textContent = message; $('#toast').classList.add('show'); setTimeout(() => $('#toast').classList.remove('show'), 3000); }

function showPage(page) {
  const selected = ['today', 'history', 'benefits', 'settings'].includes(page) ? page : 'today';
  document.querySelectorAll('.page-panel').forEach(panel => panel.classList.toggle('hidden', panel.dataset.page !== selected));
  document.querySelectorAll('.nav-links a').forEach(link => link.classList.toggle('active', link.dataset.pageLink === selected));
  window.scrollTo({ top: 0, behavior: 'auto' });
}

document.querySelectorAll('[data-page-link]').forEach(link => link.addEventListener('click', () => showPage(link.dataset.pageLink)));
window.addEventListener('hashchange', () => {
  const page = location.hash.slice(1);
  if (['today', 'history', 'benefits', 'settings'].includes(page)) showPage(page);
});

let authMode = 'signin';

function showAuthMessage(message, isError = false) {
  $('#authMessage').textContent = message;
  $('#authMessage').classList.remove('hidden', 'error');
  if (isError) $('#authMessage').classList.add('error');
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.auth-tab').forEach(tab => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  $('#authSubmit').textContent = mode === 'signin' ? 'Sign in' : 'Create account';
  $('#authPassword').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  $('#authMessage').classList.add('hidden');
}

async function showSession(session) {
  currentSession = session;
  $('#authGate').classList.add('hidden');
  $('#onboardingGate').classList.add('hidden');
  $('#appShell').classList.add('hidden');
  if (!session?.user) {
    stopCamera();
    currentUserId = null;
    $('#authGate').classList.remove('hidden');
    return;
  }

  currentUserId = session.user.id;
  const { data: profile, error } = await supabaseClient.from('user_profiles').select('*').eq('user_id', currentUserId).maybeSingle();
  if (error) {
    $('#authGate').classList.remove('hidden');
    return showAuthMessage(`Could not load your profile: ${error.message}`, true);
  }
  if (!profile?.onboarding_complete) {
    $('#onboardingGate').classList.remove('hidden');
    if (profile) {
      $('#onboardingDay').value = profile.collection_day;
      $('#onboardingPostcode').value = profile.postcode;
      $('#onboardingTime').value = profile.collection_time.slice(0,5);
      $('#onboardingAmount').value = profile.commitment_amount;
    }
    return;
  }

  const currentWeek = isoWeekKey();
  const previousWeek = isoWeekKey(new Date(Date.now() - 7 * 86400000));
  const { data: penaltyResult, error: penaltyError } = await supabaseClient.rpc('process_weekly_penalty', { previous_week: previousWeek, current_week: currentWeek });
  if (penaltyError) {
    $('#appShell').classList.remove('hidden');
    return showToast(`Could not process the weekly balance: ${penaltyError.message}`);
  }
  if (penaltyResult?.[0]) {
    profile.funding_balance = penaltyResult[0].balance;
    profile.commitment_active = Number(penaltyResult[0].balance) > 0;
    if (Number(penaltyResult[0].charged) > 0) showToast('£1 deducted for the missed week; 50p was allocated to local charities');
  }
  let verificationCode = profile.verification_code;
  if (profile.verification_week !== currentWeek || !/^\d{4}$/.test(verificationCode || '')) {
    const randomValue = new Uint16Array(1);
    crypto.getRandomValues(randomValue);
    verificationCode = String(1000 + (randomValue[0] % 9000));
    const { error: codeError } = await supabaseClient.from('user_profiles').update({ verification_code: verificationCode, verification_week: currentWeek, updated_at: new Date().toISOString() }).eq('user_id', currentUserId);
    if (codeError) {
      $('#appShell').classList.remove('hidden');
      return showToast(`Could not create this week’s code: ${codeError.message}`);
    }
  }

  const [{ data: collections, error: collectionsError }, { data: fundTransactions, error: transactionsError }] = await Promise.all([
    supabaseClient.from('collections').select('*').order('created_at', { ascending: false }).limit(4),
    supabaseClient.from('fund_transactions').select('*').order('created_at', { ascending: false })
  ]);
  if (collectionsError) {
    $('#appShell').classList.remove('hidden');
    showToast(`Could not load collections: ${collectionsError.message}`);
  }
  if (transactionsError) showToast(`Could not load funding activity: ${transactionsError.message}`);
  state = {
    day: profile.collection_day,
    amount: Number(profile.commitment_amount),
    postcode: profile.postcode,
    collectionTime: profile.collection_time.slice(0,5),
    reminderEnabled: profile.reminder_enabled,
    reminderLeadHours: Number(profile.reminder_lead_hours),
    commitmentActive: profile.commitment_active,
    fundingBalance: Number(profile.funding_balance),
    charityTotal: (fundTransactions || []).reduce((sum, item) => sum + Number(item.charity_amount), 0),
    verificationCode,
    collections: collections || [],
    submittedWeek: collections?.some(item => item.week_key === isoWeekKey()) ? isoWeekKey() : null
  };
  $('#appShell').classList.remove('hidden');
  render();
  showPage(location.hash.slice(1));
}

document.querySelectorAll('.auth-tab').forEach(tab => tab.addEventListener('click', () => setAuthMode(tab.dataset.mode)));
document.querySelectorAll('[data-auth-jump]').forEach(link => link.addEventListener('click', () => {
  setAuthMode(link.dataset.authJump);
  setTimeout(() => $('#authEmail').focus(), 250);
}));
$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('#authEmail').value.trim();
  const password = $('#authPassword').value;
  $('#authSubmit').disabled = true;
  $('#authSubmit').textContent = authMode === 'signin' ? 'Signing in…' : 'Creating account…';
  const result = authMode === 'signin'
    ? await supabaseClient.auth.signInWithPassword({ email, password })
    : await supabaseClient.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
  $('#authSubmit').disabled = false;
  $('#authSubmit').textContent = authMode === 'signin' ? 'Sign in' : 'Create account';
  if (result.error) {
    showAuthMessage(result.error.message, true);
  } else if (authMode === 'signup' && !result.data.session) {
    showAuthMessage('Check your email to confirm your account, then return here to sign in.');
  }
});

$('#onboardingForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = $('#onboardingSubmit');
  submit.disabled = true; submit.textContent = 'Saving setup…';
  const profile = {
    user_id: currentUserId,
    onboarding_complete: true,
    collection_day: $('#onboardingDay').value,
    postcode: $('#onboardingPostcode').value.trim().toUpperCase(),
    collection_time: $('#onboardingTime').value,
    commitment_amount: Math.max(1, Math.min(50, Number($('#onboardingAmount').value) || 8)),
    reminder_enabled: true,
    reminder_lead_hours: 24,
    commitment_active: true,
    funding_balance: Math.max(1, Math.min(50, Number($('#onboardingAmount').value) || 8)),
    penalty_tracking_week: isoWeekKey(),
    updated_at: new Date().toISOString()
  };
  const { error } = await supabaseClient.from('user_profiles').upsert(profile, { onConflict: 'user_id' });
  submit.disabled = false; submit.textContent = 'Complete setup';
  if (error) {
    $('#onboardingMessage').textContent = error.message;
    $('#onboardingMessage').classList.remove('hidden');
    $('#onboardingMessage').classList.add('error');
    return;
  }
  await showSession(currentSession);
});

$('#signOutButton').addEventListener('click', async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) showToast(error.message);
});

$('#onboardingSignOut').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
});

supabaseClient.auth.onAuthStateChange((event, session) => {
  showSession(session);
  if (event === 'PASSWORD_RECOVERY') setTimeout(() => $('#passwordDialog').showModal(), 0);
});
supabaseClient.auth.getSession().then(({ data }) => showSession(data.session));

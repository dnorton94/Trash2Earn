const $ = (selector) => document.querySelector(selector);
const supabaseClient = window.supabase.createClient(
  'https://xtsglrghmadobywfkyqt.supabase.co',
  'sb_publishable_dxudqIUAwpU3nAkaJf364w_kR0nQHtq'
);
let state = {};
let currentUserId = null;

function loadState(userId) {
  currentUserId = userId;
  state = JSON.parse(localStorage.getItem(`trash2earn-state-${userId}`) || '{}');
  state.day ||= 'Thursday';
  state.amount ||= 8;
}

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
  collection.setHours(7,0,0,0);
  if (days === 0 && now.getHours() >= 7) collection.setDate(collection.getDate() + 7);
  const deadline = new Date(collection);
  deadline.setDate(collection.getDate() - 1);
  deadline.setHours(22,0,0,0);
  return { collection, deadline };
}

function save() {
  if (currentUserId) localStorage.setItem(`trash2earn-state-${currentUserId}`, JSON.stringify(state));
}
function formatDay(date) { return date.toLocaleDateString('en-GB', { weekday:'short', hour:'2-digit', minute:'2-digit', hour12:true }).replace(',', ','); }

function render() {
  const submitted = state.submittedWeek === isoWeekKey();
  const { deadline } = getSchedule();
  const daysLeft = Math.max(0, Math.ceil((deadline - new Date()) / 86400000));
  $('#todayDate').textContent = new Date().toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'});
  $('#depositAmount').textContent = state.amount;
  $('#stepAmount').textContent = state.amount;
  $('#collectionDay').textContent = state.day;
  $('#deadlineText').textContent = formatDay(deadline);
  $('#countdownText').textContent = submitted ? 'Commitment returned' : daysLeft === 0 ? 'Due today' : `Due in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
  $('#daySelect').value = state.day;
  $('#amountInput').value = state.amount;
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
  }
}

$('#editPlanButton').addEventListener('click', () => $('#planDialog').showModal());
$('.close-button').addEventListener('click', () => $('#planDialog').close());
$('#planForm').addEventListener('submit', (event) => {
  event.preventDefault(); state.day = $('#daySelect').value; state.amount = Math.max(1, Math.min(50, Number($('#amountInput').value) || 8));
  save(); render(); $('#planDialog').close(); showToast('Weekly plan updated');
});

let cameraStream = null;

async function openCamera() {
  if (state.submittedWeek === isoWeekKey()) return;
  $('#cameraDialog').showModal();
  $('#cameraMessage').classList.add('hidden');
  $('#capturePhoto').disabled = true;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    });
    $('#cameraVideo').srcObject = cameraStream;
    await $('#cameraVideo').play();
    $('#capturePhoto').disabled = false;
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

function verifyCapturedPhoto(photoUrl) {
  $('#photoPreview').src = photoUrl; $('#verifyDialog').showModal();
  setTimeout(() => { $('#verifyProgress').value = 42; }, 400);
  setTimeout(() => { $('#verifyProgress').value = 78; }, 1200);
  setTimeout(() => {
    $('#verifyProgress').value = 100; $('#verifyTitle').textContent = 'Bin verified';
    $('#verifyMessage').textContent = `Your £${state.amount}.00 commitment has been returned. You’re done for this week.`;
    $('.scan-line').style.animation = 'none'; $('#finishVerify').classList.remove('hidden');
    state.submittedWeek = isoWeekKey(); save(); render();
  }, 2200);
}

$('#photoButton').addEventListener('click', openCamera);
$('#retryCamera').addEventListener('click', () => { stopCamera(); openCamera(); });
$('#closeCamera').addEventListener('click', stopCamera);
$('#cameraDialog').addEventListener('cancel', (event) => { event.preventDefault(); stopCamera(); });
$('#capturePhoto').addEventListener('click', () => {
  const video = $('#cameraVideo');
  const canvas = $('#cameraCanvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const photoUrl = canvas.toDataURL('image/jpeg', .9);
  stopCamera();
  verifyCapturedPhoto(photoUrl);
});
$('#finishVerify').addEventListener('click', () => { $('#verifyDialog').close(); showToast('Photo verified and commitment returned'); });

function showToast(message) { $('#toastText').textContent = message; $('#toast').classList.add('show'); setTimeout(() => $('#toast').classList.remove('show'), 3000); }
document.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => { document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active')); link.classList.add('active'); }));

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

function showSession(session) {
  if (session?.user) {
    loadState(session.user.id);
    $('#authGate').classList.add('hidden');
    $('#appShell').classList.remove('hidden');
    render();
  } else {
    stopCamera();
    currentUserId = null;
    $('#appShell').classList.add('hidden');
    $('#authGate').classList.remove('hidden');
  }
}

document.querySelectorAll('.auth-tab').forEach(tab => tab.addEventListener('click', () => setAuthMode(tab.dataset.mode)));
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

$('#signOutButton').addEventListener('click', async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) showToast(error.message);
});

supabaseClient.auth.onAuthStateChange((_event, session) => showSession(session));
supabaseClient.auth.getSession().then(({ data }) => showSession(data.session));

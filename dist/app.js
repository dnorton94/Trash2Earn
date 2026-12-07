const $ = (selector) => document.querySelector(selector);
const state = JSON.parse(localStorage.getItem('trash2earn-state') || '{}');
state.day ||= 'Thursday';
state.amount ||= 8;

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

function save() { localStorage.setItem('trash2earn-state', JSON.stringify(state)); }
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

$('#photoInput').addEventListener('click', (event) => { if (state.submittedWeek === isoWeekKey()) event.preventDefault(); });
$('#photoInput').addEventListener('change', (event) => {
  const file = event.target.files[0]; if (!file || state.submittedWeek === isoWeekKey()) return;
  $('#photoPreview').src = URL.createObjectURL(file); $('#verifyDialog').showModal();
  setTimeout(() => { $('#verifyProgress').value = 42; }, 400);
  setTimeout(() => { $('#verifyProgress').value = 78; }, 1200);
  setTimeout(() => {
    $('#verifyProgress').value = 100; $('#verifyTitle').textContent = 'Bin verified';
    $('#verifyMessage').textContent = `Your £${state.amount}.00 commitment has been returned. You’re done for this week.`;
    $('.scan-line').style.animation = 'none'; $('#finishVerify').classList.remove('hidden');
    state.submittedWeek = isoWeekKey(); save(); render();
  }, 2200);
});
$('#finishVerify').addEventListener('click', () => { $('#verifyDialog').close(); showToast('Photo verified and commitment returned'); });

function showToast(message) { $('#toastText').textContent = message; $('#toast').classList.add('show'); setTimeout(() => $('#toast').classList.remove('show'), 3000); }
document.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => { document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active')); link.classList.add('active'); }));
render();

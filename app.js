/* ===== NoorMaa – Pregnancy Tracker App ===== */

// ─── DATA STORE ───
const DB = {
    get(key, fallback = null) {
        try { const v = localStorage.getItem('noormaa_' + key); return v ? JSON.parse(v) : fallback; }
        catch { return fallback; }
    },
    set(key, val) { localStorage.setItem('noormaa_' + key, JSON.stringify(val)); },
    today() { return new Date().toISOString().split('T')[0]; }
};

// ─── APP STATE ───
let currentPage = 'dashboard';
let kickSession = { active: false, count: 0, startTime: null, timerInterval: null };
let currentMealType = '';
let waterNotifyInterval = null;

// ─── INIT ───
document.addEventListener('DOMContentLoaded', () => {
    // Splash screen
    setTimeout(() => {
        document.getElementById('splash-screen').style.opacity = '0';
        setTimeout(() => {
            document.getElementById('splash-screen').classList.add('hidden');
            document.getElementById('app').classList.remove('hidden');
            initApp();
        }, 400);
    }, 2200);

    document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
});

function initApp() {
    loadDashboard();
    loadWaterData();
    loadKickHistory();
    loadMealsData();
    loadVisitsData();
    loadMedicineData();
    loadTips('islamic');
    restoreWaterNotify();
}

// ─── NAVIGATION ───
function navigateTo(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');

    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const navBtn = document.querySelector(`.nav-item[data-page="${page}"]`);
    if (navBtn) navBtn.classList.add('active');
    // For items in "more" menu
    if (['doctor', 'medicine', 'tips'].includes(page)) {
        document.querySelector('.nav-item[data-page="more"]').classList.add('active');
    }

    currentPage = page;
    window.scrollTo(0, 0);

    // Refresh data
    if (page === 'dashboard') loadDashboard();
    if (page === 'water') loadWaterData();
    if (page === 'kicks') loadKickHistory();
    if (page === 'meals') loadMealsData();
    if (page === 'doctor') loadVisitsData();
    if (page === 'medicine') loadMedicineData();
}

function toggleMoreMenu() {
    const overlay = document.getElementById('more-menu-overlay');
    overlay.classList.toggle('hidden');
}

// ─── DASHBOARD ───
function loadDashboard() {
    const settings = DB.get('settings', {});
    const name = settings.name || 'Beautiful Mama';
    document.getElementById('greeting-name').textContent = name;

    // Pregnancy week
    if (settings.dueDate) {
        const due = new Date(settings.dueDate);
        const now = new Date();
        const conception = new Date(due);
        conception.setDate(conception.getDate() - 280);
        const weeks = Math.floor((now - conception) / (7 * 24 * 60 * 60 * 1000));
        const clampedWeeks = Math.max(0, Math.min(42, weeks));
        document.getElementById('week-number').textContent = clampedWeeks;
    }

    // Water
    const water = DB.get('water_' + DB.today(), 0);
    const goal = settings.waterGoal || 8;
    document.getElementById('dash-water').textContent = water + '/' + goal;

    // Kicks
    const kicks = DB.get('kicks_' + DB.today(), 0);
    document.getElementById('dash-kicks').textContent = kicks;

    // Meals
    const meals = DB.get('meals_' + DB.today(), {});
    const mealCount = Object.keys(meals).length;
    document.getElementById('dash-meals').textContent = mealCount + '/4';

    // Medicines
    const meds = DB.get('medicines', []);
    const takenToday = DB.get('meds_taken_' + DB.today(), []);
    document.getElementById('dash-meds').textContent = takenToday.length + '/' + meds.length;

    // Tip of the day
    const dayIndex = new Date().getDate() % TIPS_DATA.islamic.length;
    document.getElementById('dash-tip-text').textContent = TIPS_DATA.islamic[dayIndex].body;

    // Upcoming visits
    loadDashUpcoming();
}

function loadDashUpcoming() {
    const visits = DB.get('visits', []);
    const now = new Date();
    const upcoming = visits
        .filter(v => new Date(v.datetime) >= now)
        .sort((a, b) => new Date(a.datetime) - new Date(b.datetime))
        .slice(0, 3);

    const container = document.getElementById('dash-upcoming');
    if (upcoming.length === 0) {
        container.innerHTML = '<p class="empty-state">No upcoming appointments</p>';
        return;
    }
    container.innerHTML = upcoming.map(v => {
        const d = new Date(v.datetime);
        const day = d.getDate();
        const month = d.toLocaleString('en', { month: 'short' });
        return `<div class="upcoming-card">
            <div class="upcoming-date"><span class="day">${day}</span><span class="month">${month}</span></div>
            <div class="upcoming-info">
                <div class="visit-doctor-name">${escHtml(v.doctor)}</div>
                <div class="visit-purpose">${escHtml(v.purpose)}</div>
            </div>
        </div>`;
    }).join('');
}

// ─── WATER INTAKE ───
function loadWaterData() {
    const settings = DB.get('settings', {});
    const goal = settings.waterGoal || 8;
    const count = DB.get('water_' + DB.today(), 0);
    updateWaterUI(count, goal);
    loadWaterChart();
}

function updateWaterUI(count, goal) {
    document.getElementById('water-count').textContent = count;
    document.querySelector('.water-goal').textContent = '/ ' + goal + ' glasses';

    // Ring progress
    const pct = Math.min(count / goal, 1);
    const circumference = 2 * Math.PI * 85;
    const offset = circumference * (1 - pct);
    document.getElementById('water-ring-fill').style.strokeDashoffset = offset;
}

function addWater() {
    const settings = DB.get('settings', {});
    const goal = settings.waterGoal || 8;
    let count = DB.get('water_' + DB.today(), 0);
    count++;
    DB.set('water_' + DB.today(), count);
    updateWaterUI(count, goal);

    // Animate button
    const btn = document.getElementById('btn-add-water');
    btn.style.transform = 'scale(0.9)';
    setTimeout(() => btn.style.transform = '', 150);
}

function removeWater() {
    const settings = DB.get('settings', {});
    const goal = settings.waterGoal || 8;
    let count = DB.get('water_' + DB.today(), 0);
    if (count > 0) count--;
    DB.set('water_' + DB.today(), count);
    updateWaterUI(count, goal);
}

function loadWaterChart() {
    const settings = DB.get('settings', {});
    const goal = settings.waterGoal || 8;
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const today = new Date();
    let html = '';
    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().split('T')[0];
        const val = DB.get('water_' + key, 0);
        const heightPct = Math.min((val / goal) * 100, 100);
        const dayName = days[d.getDay()];
        const isToday = i === 0;
        html += `<div class="water-bar-wrapper">
            <span class="water-bar-count">${val}</span>
            <div class="water-bar ${val > 0 ? 'filled' : ''}" style="height:${Math.max(heightPct, 5)}%"></div>
            <span class="water-bar-label" style="${isToday ? 'font-weight:700;color:var(--emerald-700)' : ''}">${dayName}</span>
        </div>`;
    }
    document.getElementById('water-chart').innerHTML = html;
}

// Water notifications
function toggleWaterNotify() {
    const toggle = document.getElementById('water-notify-toggle');
    if (toggle.checked) {
        if ('Notification' in window) {
            Notification.requestPermission().then(perm => {
                if (perm === 'granted') {
                    DB.set('water_notify', true);
                    startWaterReminder();
                } else {
                    toggle.checked = false;
                    DB.set('water_notify', false);
                }
            });
        }
    } else {
        DB.set('water_notify', false);
        stopWaterReminder();
    }
}

function startWaterReminder() {
    stopWaterReminder();
    waterNotifyInterval = setInterval(() => {
        if (document.hidden) {
            new Notification('💧 NoorMaa – Water Reminder', {
                body: 'Time to drink a glass of water, dear mama! Stay hydrated for you & baby 🤰',
                icon: '💧',
                tag: 'water-reminder'
            });
        }
    }, 90 * 60 * 1000); // 1.5 hours
}

function stopWaterReminder() {
    if (waterNotifyInterval) {
        clearInterval(waterNotifyInterval);
        waterNotifyInterval = null;
    }
}

function restoreWaterNotify() {
    const enabled = DB.get('water_notify', false);
    document.getElementById('water-notify-toggle').checked = enabled;
    if (enabled) startWaterReminder();
}

// ─── KICK COUNTER ───
function startKickSession() {
    kickSession.active = true;
    kickSession.count = 0;
    kickSession.startTime = Date.now();

    document.getElementById('kick-count-big').textContent = '0';
    document.getElementById('btn-start-session').classList.add('hidden');
    document.getElementById('btn-stop-session').classList.remove('hidden');
    document.getElementById('btn-kick').classList.remove('disabled');

    kickSession.timerInterval = setInterval(updateKickTimer, 1000);
}

function stopKickSession() {
    kickSession.active = false;
    clearInterval(kickSession.timerInterval);

    document.getElementById('btn-start-session').classList.remove('hidden');
    document.getElementById('btn-stop-session').classList.add('hidden');
    document.getElementById('btn-kick').classList.add('disabled');

    // Save session
    if (kickSession.count > 0) {
        const sessions = DB.get('kick_sessions', []);
        const duration = Math.floor((Date.now() - kickSession.startTime) / 1000);
        sessions.unshift({
            date: DB.today(),
            time: new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }),
            count: kickSession.count,
            duration: duration
        });
        DB.set('kick_sessions', sessions.slice(0, 50));

        // Update daily
        const dailyKicks = DB.get('kicks_' + DB.today(), 0);
        DB.set('kicks_' + DB.today(), dailyKicks + kickSession.count);
    }

    loadKickHistory();
}

function recordKick() {
    if (!kickSession.active) return;
    kickSession.count++;
    document.getElementById('kick-count-big').textContent = kickSession.count;

    // Animate
    const btn = document.getElementById('btn-kick');
    btn.classList.add('kick-animate');
    setTimeout(() => btn.classList.remove('kick-animate'), 300);
}

function updateKickTimer() {
    const elapsed = Math.floor((Date.now() - kickSession.startTime) / 1000);
    const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
    const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
    const s = String(elapsed % 60).padStart(2, '0');
    document.getElementById('kick-timer').textContent = `${h}:${m}:${s}`;
}

function loadKickHistory() {
    const sessions = DB.get('kick_sessions', []);
    const container = document.getElementById('kick-history-list');
    if (sessions.length === 0) {
        container.innerHTML = '<p class="empty-state">No sessions recorded yet</p>';
        return;
    }
    container.innerHTML = sessions.slice(0, 10).map((s, i) => {
        const durMin = Math.floor(s.duration / 60);
        const durSec = s.duration % 60;
        return `<div class="history-item">
            <div class="history-item-left">
                <span class="history-item-title">${s.date} at ${s.time}</span>
                <span class="history-item-sub">${durMin}m ${durSec}s session</span>
            </div>
            <span class="history-item-value">${s.count} kicks</span>
        </div>`;
    }).join('');
}

// ─── MEALS TRACKER ───
function loadMealsData() {
    const meals = DB.get('meals_' + DB.today(), {});
    ['suhoor', 'lunch', 'snacks', 'dinner'].forEach(type => {
        const status = document.getElementById('meal-' + type + '-status');
        const card = document.getElementById('meal-' + type);
        if (meals[type]) {
            status.textContent = '✓ Logged';
            card.classList.add('logged');
        } else {
            status.textContent = 'Not logged';
            card.classList.remove('logged');
        }
    });
    loadMealSuggestions();
    loadMealLog();
}

function openMealModal(type) {
    currentMealType = type;
    const names = { suhoor: 'Suhoor / Breakfast', lunch: 'Lunch', snacks: 'Snacks', dinner: 'Dinner / Iftar' };
    document.getElementById('meal-modal-title').textContent = 'Log ' + names[type];
    const existing = DB.get('meals_' + DB.today(), {});
    if (existing[type]) {
        document.getElementById('meal-input').value = existing[type].food || '';
        document.getElementById('meal-notes').value = existing[type].notes || '';
    } else {
        document.getElementById('meal-input').value = '';
        document.getElementById('meal-notes').value = '';
    }
    document.getElementById('meal-modal').classList.remove('hidden');
}

function closeMealModal() {
    document.getElementById('meal-modal').classList.add('hidden');
}

function saveMeal() {
    const food = document.getElementById('meal-input').value.trim();
    if (!food) return;
    const notes = document.getElementById('meal-notes').value.trim();
    const meals = DB.get('meals_' + DB.today(), {});
    meals[currentMealType] = {
        food, notes,
        time: new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })
    };
    DB.set('meals_' + DB.today(), meals);
    closeMealModal();
    loadMealsData();
}

function loadMealLog() {
    const meals = DB.get('meals_' + DB.today(), {});
    const container = document.getElementById('meal-log-list');
    const names = { suhoor: '🌅 Suhoor/Breakfast', lunch: '☀️ Lunch', snacks: '🫐 Snacks', dinner: '🌙 Dinner/Iftar' };
    const entries = Object.entries(meals);
    if (entries.length === 0) {
        container.innerHTML = '<p class="empty-state">No meals logged today</p>';
        return;
    }
    container.innerHTML = entries.map(([type, data]) => `
        <div class="history-item">
            <div class="history-item-left">
                <span class="history-item-title">${names[type] || type}</span>
                <span class="history-item-sub">${escHtml(data.food)}</span>
            </div>
            <span style="font-size:12px;color:var(--text-muted)">${data.time}</span>
        </div>
    `).join('');
}

function loadMealSuggestions() {
    const suggestions = [
        { emoji: '🥛', name: 'Milk & Dates', desc: 'Sunnah food, rich in calcium & iron' },
        { emoji: '🍳', name: 'Egg & Roti', desc: 'Protein-rich desi breakfast' },
        { emoji: '🍲', name: 'Dal Chawal', desc: 'Balanced protein & carbs' },
        { emoji: '🥜', name: 'Dry Fruits Mix', desc: 'Almonds, walnuts, dates – a power snack' },
        { emoji: '🍌', name: 'Banana & Honey', desc: 'Energy boost, folate-rich' },
        { emoji: '🥗', name: 'Veggie Salad', desc: 'Fiber & vitamins for mama & baby' },
        { emoji: '🫖', name: 'Saffron Milk', desc: 'Traditional desi pregnancy drink' },
        { emoji: '🍗', name: 'Chicken Soup', desc: 'Nourishing halal broth' }
    ];
    const container = document.getElementById('meal-suggestions');
    container.innerHTML = suggestions.map(s => `
        <div class="suggestion-card">
            <div class="sug-emoji">${s.emoji}</div>
            <div class="sug-name">${s.name}</div>
            <div class="sug-desc">${s.desc}</div>
        </div>
    `).join('');
}

// ─── DOCTOR VISITS ───
function loadVisitsData() {
    const visits = DB.get('visits', []);
    const now = new Date();
    const upcoming = visits.filter(v => new Date(v.datetime) >= now).sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
    const past = visits.filter(v => new Date(v.datetime) < now).sort((a, b) => new Date(b.datetime) - new Date(a.datetime));

    renderVisits('upcoming-visits', upcoming, true);
    renderVisits('past-visits', past, false);
}

function renderVisits(containerId, visits, isUpcoming) {
    const container = document.getElementById(containerId);
    if (visits.length === 0) {
        container.innerHTML = `<p class="empty-state">No ${isUpcoming ? 'upcoming' : 'past'} visits</p>`;
        return;
    }
    container.innerHTML = visits.map(v => {
        const d = new Date(v.datetime);
        const dateStr = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        const timeStr = d.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' });
        return `<div class="visit-card">
            <div class="visit-card-icon">${isUpcoming ? '📅' : '✅'}</div>
            <div class="visit-card-info">
                <div class="visit-card-doctor">${escHtml(v.doctor)}</div>
                <div class="visit-card-purpose">${escHtml(v.purpose)}</div>
                <div class="visit-card-time">${dateStr} at ${timeStr}</div>
                ${v.notes ? `<div class="visit-card-notes">${escHtml(v.notes)}</div>` : ''}
            </div>
            <div class="visit-card-actions">
                <button class="btn-del" onclick="deleteVisit('${v.id}')" title="Delete">🗑️</button>
            </div>
        </div>`;
    }).join('');
}

function openVisitModal() {
    document.getElementById('visit-doctor').value = '';
    document.getElementById('visit-datetime').value = '';
    document.getElementById('visit-purpose').value = '';
    document.getElementById('visit-notes').value = '';
    document.getElementById('visit-modal').classList.remove('hidden');
}

function closeVisitModal() {
    document.getElementById('visit-modal').classList.add('hidden');
}

function saveVisit() {
    const doctor = document.getElementById('visit-doctor').value.trim();
    const datetime = document.getElementById('visit-datetime').value;
    const purpose = document.getElementById('visit-purpose').value.trim();
    const notes = document.getElementById('visit-notes').value.trim();
    if (!doctor || !datetime) return;

    const visits = DB.get('visits', []);
    visits.push({ id: Date.now().toString(), doctor, datetime, purpose, notes });
    DB.set('visits', visits);
    closeVisitModal();
    loadVisitsData();
}

function deleteVisit(id) {
    let visits = DB.get('visits', []);
    visits = visits.filter(v => v.id !== id);
    DB.set('visits', visits);
    loadVisitsData();
}

// ─── MEDICINE RECORDS ───
function loadMedicineData() {
    const meds = DB.get('medicines', []);
    const takenToday = DB.get('meds_taken_' + DB.today(), []);

    // Today's medicines
    const todayContainer = document.getElementById('medicine-today-list');
    if (meds.length === 0) {
        todayContainer.innerHTML = '<p class="empty-state">No medicines added yet</p>';
    } else {
        todayContainer.innerHTML = meds.map(m => {
            const isTaken = takenToday.includes(m.id);
            return `<div class="medicine-card ${isTaken ? 'taken' : ''}">
                <div class="med-icon">💊</div>
                <div class="med-info">
                    <div class="med-name">${escHtml(m.name)}</div>
                    <div class="med-dosage">${escHtml(m.dosage)} • ${formatFreq(m.frequency)}</div>
                    ${m.time ? `<div class="med-time">⏰ ${m.time}</div>` : ''}
                </div>
                <div class="med-actions">
                    <button class="med-check ${isTaken ? 'checked' : ''}" onclick="toggleMedTaken('${m.id}')">✓</button>
                    <button class="med-delete" onclick="deleteMedicine('${m.id}')">🗑️</button>
                </div>
            </div>`;
        }).join('');
    }

    // All medicines list
    const allContainer = document.getElementById('medicine-all-list');
    if (meds.length === 0) {
        allContainer.innerHTML = '<p class="empty-state">No medicines recorded</p>';
    } else {
        allContainer.innerHTML = meds.map(m => `
            <div class="history-item">
                <div class="history-item-left">
                    <span class="history-item-title">${escHtml(m.name)}</span>
                    <span class="history-item-sub">${escHtml(m.dosage)} • ${formatFreq(m.frequency)}</span>
                </div>
                <button class="history-item-delete" onclick="deleteMedicine('${m.id}')">🗑️</button>
            </div>
        `).join('');
    }
}

function openMedicineModal() {
    document.getElementById('med-name').value = '';
    document.getElementById('med-dosage').value = '';
    document.getElementById('med-frequency').value = 'once';
    document.getElementById('med-time').value = '';
    document.getElementById('medicine-modal').classList.remove('hidden');
}

function closeMedicineModal() {
    document.getElementById('medicine-modal').classList.add('hidden');
}

function saveMedicine() {
    const name = document.getElementById('med-name').value.trim();
    const dosage = document.getElementById('med-dosage').value.trim();
    const frequency = document.getElementById('med-frequency').value;
    const time = document.getElementById('med-time').value;
    if (!name) return;

    const meds = DB.get('medicines', []);
    meds.push({ id: Date.now().toString(), name, dosage, frequency, time });
    DB.set('medicines', meds);
    closeMedicineModal();
    loadMedicineData();
}

function toggleMedTaken(id) {
    let taken = DB.get('meds_taken_' + DB.today(), []);
    if (taken.includes(id)) {
        taken = taken.filter(t => t !== id);
    } else {
        taken.push(id);
    }
    DB.set('meds_taken_' + DB.today(), taken);
    loadMedicineData();
}

function deleteMedicine(id) {
    let meds = DB.get('medicines', []);
    meds = meds.filter(m => m.id !== id);
    DB.set('medicines', meds);
    loadMedicineData();
}

function formatFreq(f) {
    const map = { once: 'Once daily', twice: 'Twice daily', thrice: '3x daily', asneeded: 'As needed' };
    return map[f] || f;
}

// ─── TIPS & DUAS ───
const TIPS_DATA = {
    islamic: [
        {
            emoji: '🤲', title: 'Dua for Righteous Children',
            arabic: 'رَبِّ هَبْ لِي مِنَ الصَّالِحِينَ',
            translation: '"My Lord, grant me [a child] from among the righteous." (Quran 37:100)',
            body: 'Prophet Ibrahim (AS) made this beautiful dua. Recite it regularly during your pregnancy for righteous offspring.'
        },
        {
            emoji: '🕌', title: 'Dua for a Healthy Baby',
            arabic: 'رَبِّ لَا تَذَرْنِي فَرْدًا وَأَنتَ خَيْرُ الْوَارِثِينَ',
            translation: '"My Lord, do not leave me alone [with no heir], and You are the best of inheritors." (Quran 21:89)',
            body: 'Zakariya (AS) prayed for a child with this dua. It reminds us that Allah is the ultimate giver of all blessings.'
        },
        {
            emoji: '📖', title: 'Read Surah Maryam',
            body: 'Reading Surah Maryam during pregnancy is considered blessed. It tells the story of Maryam (AS) and the birth of Isa (AS), providing comfort and reminding us of Allah\'s miracles.'
        },
        {
            emoji: '🤲', title: 'Dua for Protection',
            arabic: 'أُعِيذُكَ بِكَلِمَاتِ اللَّهِ التَّامَّةِ مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ',
            translation: '"I seek refuge in the perfect words of Allah from every devil and every poisonous reptile."',
            body: 'The Prophet (PBUH) used to recite this for Hasan and Husain. You can say it for your unborn baby too.'
        },
        {
            emoji: '💚', title: 'Trust in Allah\'s Plan',
            arabic: 'وَعَسَىٰ أَن تَكْرَهُوا شَيْئًا وَهُوَ خَيْرٌ لَّكُمْ',
            translation: '"Perhaps you dislike something which is good for you." (Quran 2:216)',
            body: 'Pregnancy can be challenging. Trust that every difficulty carries hidden blessings from Allah SWT.'
        },
        {
            emoji: '🌿', title: 'Eating Halal & Tayyib',
            body: 'The Quran instructs us to eat food that is both Halal (permissible) and Tayyib (pure/wholesome). During pregnancy, choosing nutritious halal food benefits both you and your baby\'s spiritual and physical health.'
        },
        {
            emoji: '🕋', title: 'Dua at Sahur Time',
            arabic: 'اللَّهُمَّ بَارِكْ لَنَا فِيمَا رَزَقْتَنَا',
            translation: '"O Allah, bless us in what You have provided for us."',
            body: 'Even if you\'re not fasting during pregnancy (which is permitted), the early morning hours are blessed for making dua.'
        },
        {
            emoji: '🤲', title: 'Patience & Reward',
            arabic: 'إِنَّ مَعَ الْعُسْرِ يُسْرًا',
            translation: '"Indeed, with hardship comes ease." (Quran 94:6)',
            body: 'The discomforts of pregnancy are a form of ibadah. Allah rewards mothers immensely for bearing children.'
        }
    ],
    health: [
        { emoji: '💊', title: 'Folic Acid is Essential', body: 'Take 400-800mcg of folic acid daily, especially in the first trimester. It helps prevent neural tube defects in your baby.' },
        { emoji: '🚶‍♀️', title: 'Gentle Exercise', body: 'Walking for 20-30 minutes daily helps reduce swelling, improves mood, and prepares your body for delivery. Always consult your doctor first.' },
        { emoji: '😴', title: 'Sleep on Your Left Side', body: 'Sleeping on your left side improves blood flow to your baby and reduces swelling. Use pillows for support!' },
        { emoji: '🏥', title: 'Regular Check-ups', body: 'Don\'t skip any prenatal visits. Regular monitoring helps catch and address any issues early for a healthy pregnancy.' },
        { emoji: '🧘‍♀️', title: 'Manage Stress', body: 'Practice deep breathing, gentle stretching, or dhikr to manage stress. High stress can affect your baby\'s development.' },
        { emoji: '🦷', title: 'Dental Care Matters', body: 'Pregnancy hormones can affect your gums. Maintain oral hygiene and visit a dentist if you notice bleeding gums.' },
        { emoji: '💧', title: 'Stay Hydrated', body: 'Drink at least 8-10 glasses of water daily. Dehydration can cause contractions and affect amniotic fluid levels.' },
        { emoji: '🌡️', title: 'Watch for Warning Signs', body: 'Contact your doctor immediately if you experience severe headache, vision changes, heavy bleeding, or reduced baby movement.' }
    ],
    nutrition: [
        { emoji: '🥛', title: 'Calcium-Rich Foods', body: 'Your baby needs calcium for bone development. Include milk, yogurt, paneer, and leafy greens like palak in your diet.' },
        { emoji: '🫘', title: 'Iron-Rich Desi Foods', body: 'Prevent anemia with iron-rich foods: dates (khajoor), spinach, lentils (dal), jaggery (gur), and pomegranate.' },
        { emoji: '🥚', title: 'Protein Power', body: 'Aim for 70-100g of protein daily from halal sources: eggs, chicken, fish, dal, paneer, and nuts.' },
        { emoji: '🫐', title: 'Folate-Rich Foods', body: 'Natural folate sources include: green leafy vegetables, citrus fruits, beans, and fortified cereals.' },
        { emoji: '🐟', title: 'Omega-3 Fatty Acids', body: 'DHA is crucial for baby\'s brain development. Include walnuts, chia seeds, and safe fish varieties in your diet.' },
        { emoji: '🚫', title: 'Foods to Avoid', body: 'Avoid: raw/undercooked meat, excessive caffeine, unpasteurized dairy, raw papaya, and very spicy street food.' },
        { emoji: '🍌', title: 'Bananas for Morning Sickness', body: 'Bananas are gentle on the stomach and rich in potassium and vitamin B6, which can help reduce nausea.' },
        { emoji: '🥜', title: 'Healthy Snacking', body: 'Keep almonds, dates, roasted chana, and fresh fruits handy for nutritious snacking between meals.' }
    ],
    trimester: [
        { emoji: '1️⃣', title: 'First Trimester (Weeks 1-12)', body: 'Your baby\'s major organs are forming. You may experience morning sickness, fatigue, and mood changes. Start prenatal vitamins and folic acid. Avoid heavy lifting and get plenty of rest.' },
        { emoji: '🤢', title: 'Managing Morning Sickness', body: 'Eat small, frequent meals. Try ginger tea, dry crackers before getting up, and avoid strong smells. Suhoor foods like dry toast can help.' },
        { emoji: '2️⃣', title: 'Second Trimester (Weeks 13-26)', body: 'The "golden period"! Energy returns, baby bump shows, and you\'ll feel your baby\'s first kicks around week 18-22. Get your anomaly scan done at week 20.' },
        { emoji: '👶', title: 'Feeling Baby\'s Movements', body: 'You\'ll feel flutters (quickening) around weeks 18-22. Track your baby\'s kicks daily after week 28 – aim for 10 movements in 2 hours.' },
        { emoji: '3️⃣', title: 'Third Trimester (Weeks 27-40)', body: 'Baby is growing rapidly! You may experience backache, heartburn, and frequent urination. Start preparing your hospital bag by week 36.' },
        { emoji: '🎒', title: 'Hospital Bag Checklist', body: 'Pack: comfortable clothes, prayer mat & Quran, toiletries, baby clothes, diapers, documents, and snacks (dates are Sunnah!).' },
        { emoji: '🤱', title: 'Preparing for Birth', body: 'Learn about breathing techniques, discuss your birth preferences with your doctor, and make dua for a safe delivery. Recite Surah Inshirah for ease.' },
        { emoji: '👣', title: 'After Birth – First 40 Days', body: 'Rest and recover during the post-partum period. Accept help from family, eat nutritious food, and bond with your baby through breastfeeding and lots of love.' }
    ]
};

function loadTips(category) {
    const container = document.getElementById('tips-content');
    const tips = TIPS_DATA[category] || [];
    container.innerHTML = tips.map(t => `
        <div class="tip-card">
            <div class="tip-card-header">
                <span class="tip-card-emoji">${t.emoji}</span>
                <span class="tip-card-title">${t.title}</span>
            </div>
            ${t.arabic ? `<div class="tip-card-arabic">${t.arabic}</div>` : ''}
            ${t.translation ? `<p class="tip-card-translation">${t.translation}</p>` : ''}
            <p class="tip-card-body">${t.body}</p>
        </div>
    `).join('');
}

function switchTipTab(tab) {
    document.querySelectorAll('.tips-tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`.tips-tab[data-tab="${tab}"]`).classList.add('active');
    loadTips(tab);
}

// ─── SETTINGS ───
function openSettingsModal() {
    const settings = DB.get('settings', {});
    document.getElementById('setting-name').value = settings.name || '';
    document.getElementById('setting-duedate').value = settings.dueDate || '';
    document.getElementById('setting-watergoal').value = settings.waterGoal || 8;
    document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettingsModal() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function saveSettings() {
    const name = document.getElementById('setting-name').value.trim();
    const dueDate = document.getElementById('setting-duedate').value;
    const waterGoal = parseInt(document.getElementById('setting-watergoal').value) || 8;
    DB.set('settings', { name, dueDate, waterGoal });
    closeSettingsModal();
    loadDashboard();
    loadWaterData();
}

// ─── HELPERS ───
function escHtml(str) {
    const div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
}

// ─── SERVICE WORKER ───
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { });
}

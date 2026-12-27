function getLocalDateStr(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

let currentOffset = 0;
const activeDate = () => getLocalDateStr(currentOffset);

function changeDate(delta) {
  currentOffset += delta;
  document.getElementById('preview').style.display = 'none';
  document.getElementById('statusText').innerText = '';
  render();
}

function getSettings() {
  return {
    apiKey: localStorage.getItem('gemini_api_key') || '',
    goal: Number(localStorage.getItem('daily_cal_goal') || 1800),
    waterGoal: Number(localStorage.getItem('daily_water_goal') || 2000)
  };
}

function openSettings() {
  const s = getSettings();
  document.getElementById('apiKeyInput').value = s.apiKey;
  document.getElementById('goalInput').value = s.goal;
  document.getElementById('waterGoalInput').value = s.waterGoal;
  document.getElementById('settingsModal').style.display = 'flex';
}

function saveSettings() {
  localStorage.setItem('gemini_api_key', document.getElementById('apiKeyInput').value.trim());
  localStorage.setItem('daily_cal_goal', document.getElementById('goalInput').value || 1800);
  localStorage.setItem('daily_water_goal', document.getElementById('waterGoalInput').value || 2000);
  document.getElementById('settingsModal').style.display = 'none';
  render();
}

const getLogs = () => JSON.parse(localStorage.getItem('food_log_' + activeDate()) || '[]');
const saveLogs = (logs) => { localStorage.setItem('food_log_' + activeDate(), JSON.stringify(logs)); render(); };
const deleteItem = (idx) => { const logs = getLogs(); logs.splice(idx, 1); saveLogs(logs); };

const getWater = () => Number(localStorage.getItem('water_log_' + activeDate()) || 0);
const addWater = (ml) => { localStorage.setItem('water_log_' + activeDate(), getWater() + ml); render(); };
function customWater() {
  const val = prompt('請輸入飲水毫升數 (ml)，例如 350：');
  if (val && !isNaN(val)) addWater(Number(val));
}
function resetWater() {
  if (confirm('確定要將這天的飲水量歸零嗎？')) { localStorage.setItem('water_log_' + activeDate(), 0); render(); }
}

const getWeight = (dStr) => localStorage.getItem('weight_log_' + dStr) || '';
function saveWeight() {
  const val = document.getElementById('weightInput').value.trim();
  if (!val || isNaN(val)) { alert('請輸入正確的公斤數，例如 65.4'); return; }
  localStorage.setItem('weight_log_' + activeDate(), Number(val).toFixed(1));
  document.getElementById('weightInput').value = '';
  render();
}

function render() {
  const dStr = activeDate();
  document.getElementById('currentDateLabel').innerText = '📅 ' + (currentOffset === 0 ? `${dStr} (今天)` : (currentOffset === -1 ? `${dStr} (昨天)` : dStr));
  const s = getSettings();
  document.getElementById('calGoalText').innerText = `目標: ${s.goal} kcal`;

  const logs = getLogs();
  let cal = 0, pro = 0, carb = 0, fat = 0;
  const listEl = document.getElementById('foodList');
  listEl.innerHTML = logs.length ? '' : '<div style="color:#9ca3af; font-size:0.85rem;">這天尚無餐點紀錄</div>';

  logs.forEach((item, i) => {
    cal += item.calories; pro += item.protein; carb += item.carbs; fat += item.fat;
    listEl.innerHTML += `<div class="food-item"><div><div class="food-name">${item.name} <span style="font-weight:400; color:#6b7280;">(${item.grams}g)</span></div><div class="food-meta">🔥 ${item.calories} kcal ｜ 蛋 ${item.protein}g・碳 ${item.carbs}g・脂 ${item.fat}g</div></div><button class="del-btn" onclick="deleteItem(${i})">刪除</button></div>`;
  });

  document.getElementById('totCal').innerText = Math.round(cal);
  document.getElementById('totPro').innerText = Math.round(pro) + 'g';
  document.getElementById('totCarb').innerText = Math.round(carb) + 'g';
  document.getElementById('totFat').innerText = Math.round(fat) + 'g';

  const w = getWater();
  document.getElementById('waterVal').innerText = w;
  document.getElementById('waterGoalLabel').innerText = `/ ${s.waterGoal} ml`;
  document.getElementById('waterBar').style.width = Math.min(100, Math.round((w / s.waterGoal) * 100)) + '%';

  const curW = getWeight(dStr);
  const prevW = getWeight(getLocalDateStr(currentOffset - 1));
  document.getElementById('weightDisplay').innerText = curW || '--';
  const diffEl = document.getElementById('weightDiff');
  if (curW && prevW) {
    const diff = (Number(curW) - Number(prevW)).toFixed(1);
    diffEl.innerText = diff > 0 ? `+${diff}kg` : `${diff}kg`;
  } else { diffEl.innerText = ''; }
}

function compressImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 800 / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8).split(',')[1]);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleImage(event) {
  const file = event.target.files[0];
  if (!file) return;
  const { apiKey } = getSettings();
  if (!apiKey) { alert('請先點右上角「設定」填入 Gemini API Key！'); openSettings(); return; }

  const preview = document.getElementById('preview');
  preview.src = URL.createObjectURL(file);
  preview.style.display = 'block';
  const status = document.getElementById('statusText');
  status.innerText = '⏳ AI 正在分析食物成分與熱量...';

  try {
    const base64Data = await compressImage(file);
    const prompt = '你是一位台灣專業營養師。請辨識照片中的所有食物，估算各自重量(克)、熱量(kcal)、蛋白質(g)、碳水化合物(g)、脂肪(g)。請嚴格只回傳純 JSON 陣列，不要任何 markdown 標記或額外文字，格式如下：[{"name":"食物名稱","grams":150,"calories":250,"protein":20,"carbs":15,"fat":10}]';
    const host = 'generativelanguage' + '.googleapis.com';
    const url = 'https://' + host + '/v1beta/models/gemini-2.5-flash:generateContent?key=' + apiKey;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: base64Data } }] }] })
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    let rawText = data.candidates[0].content.parts[0].text.replace(/```json|```/g, '').trim();
    const items = JSON.parse(rawText);

    const logs = getLogs();
    items.forEach(it => logs.push({
      name: it.name || '未知食物', grams: Number(it.grams) || 0, calories: Number(it.calories) || 0,
      protein: Number(it.protein) || 0, carbs: Number(it.carbs) || 0, fat: Number(it.fat) || 0
    }));
    saveLogs(logs);
    status.innerText = `✅ 已自動加入 ${items.length} 項食物紀錄！`;
  } catch (err) {
    status.innerText = '❌ 分析失敗：' + err.message;
  }
  event.target.value = '';
}

render();
if (!getSettings().apiKey) setTimeout(openSettings, 400);

const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 👥 25位師傅名單
let masters = [
    { id: "M01", name: "師傅 01", defaultShift: "早班", phoneTail: "1111" },
    { id: "M02", name: "師傅 02", defaultShift: "早班", phoneTail: "2222" },
    { id: "M03", name: "師傅 03", defaultShift: "早班", phoneTail: "3333" },
    { id: "M04", name: "師傅 04", defaultShift: "早班", phoneTail: "4444" },
    { id: "M05", name: "師傅 05", defaultShift: "早班", phoneTail: "5555" },
    { id: "M06", name: "師傅 06", defaultShift: "早班", phoneTail: "6666" },
    { id: "M07", name: "師傅 07", defaultShift: "早班", phoneTail: "7777" },
    { id: "M08", name: "師傅 08", defaultShift: "早班", phoneTail: "8888" },
    { id: "M09", name: "師傅 09", defaultShift: "早班", phoneTail: "9999" },
    { id: "M10", name: "師傅 10", defaultShift: "早班", phoneTail: "1234" },
    
    { id: "M11", name: "師傅 11", defaultShift: "晚班", phoneTail: "5678" },
    { id: "M12", name: "師傅 12", defaultShift: "晚班", phoneTail: "9012" },
    { id: "M13", name: "師傅 13", defaultShift: "晚班", phoneTail: "3456" },
    { id: "M14", name: "師傅 14", defaultShift: "晚班", phoneTail: "7890" },
    { id: "M15", name: "師傅 15", defaultShift: "晚班", phoneTail: "1122" },
    { id: "M16", name: "師傅 16", defaultShift: "晚班", phoneTail: "3344" },
    { id: "M17", name: "師傅 17", defaultShift: "晚班", phoneTail: "5566" },
    { id: "M18", name: "師傅 18", defaultShift: "晚班", phoneTail: "7788" },
    { id: "M19", name: "師傅 19", defaultShift: "晚班", phoneTail: "9900" },
    { id: "M20", name: "師傅 20", defaultShift: "晚班", phoneTail: "1212" },
    { id: "M21", name: "師傅 21", defaultShift: "晚班", phoneTail: "3434" },
    { id: "M22", name: "師傅 22", defaultShift: "晚班", phoneTail: "5656" },
    { id: "M23", name: "師傅 23", defaultShift: "晚班", phoneTail: "7878" },
    { id: "M24", name: "師傅 24", defaultShift: "晚班", phoneTail: "9090" },
    { id: "M25", name: "師傅 25", defaultShift: "晚班", phoneTail: "9876" }
];

let offPreferences = {}; 
let finalSchedule = {};   
let currentShortages = []; // 儲存當前班表的缺人警示

app.post('/api/verify-master', (req, res) => {
    const { masterId, phoneTail } = req.body;
    const master = masters.find(m => m.id === masterId);
    if (!master || master.phoneTail !== phoneTail) {
        return res.status(401).json({ success: false, message: "❌ 驗證失敗：手機後四碼不正確！" });
    }
    res.json({ success: true, savedOffs: offPreferences[masterId] || [] });
});

app.post('/api/submit-off-dates', (req, res) => {
    const { masterId, phoneTail, dates } = req.body;
    const master = masters.find(m => m.id === masterId);
    if (!master || master.phoneTail !== phoneTail) {
        return res.status(401).json({ success: false, message: "安全校驗失敗，拒絕寫入。" });
    }
    offPreferences[masterId] = dates;
    res.json({ success: true, message: "🎉 排休意願提交成功！" });
});

app.get('/api/admin-init', (req, res) => {
    const safeMasters = masters.map(({phoneTail, ...rest}) => rest);
    res.json({ masters: safeMasters, offPreferences, finalSchedule, shortages: currentShortages });
});

// 🧠 自動排班演算法 + 缺人偵測機制
app.post('/api/auto-assign', (req, res) => {
    const { year, month } = req.body;
    const daysInMonth = new Date(year, month, 0).getDate();
    
    let newSchedule = {};
    let shortages = []; // 本次排班的缺人紀錄
    let workCounters = {};
    masters.forEach(m => workCounters[m.id] = 0);

    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dateObj = new Date(year, month - 1, day);
        const dayOfWeek = dateObj.getDay();
        const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
        const weekName = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"][dayOfWeek];

        const targetEarly = isWeekend ? 10 : 7;
        const targetLate = isWeekend ? 15 : 13;

        newSchedule[dateStr] = {};

        // 1. 篩選當天可以上班的師傅
        let availableMasters = masters.filter(m => {
            const mOffs = offPreferences[m.id] || [];
            return !mOffs.includes(dateStr);
        });

        // 2. 依累積上班天數排序（平準化）
        availableMasters.sort((a, b) => {
            if (workCounters[a.id] !== workCounters[b.id]) {
                return workCounters[a.id] - workCounters[b.id];
            }
            return Math.random() - 0.5;
        });

        let availableEarly = availableMasters.filter(m => m.defaultShift === "早班");
        let availableLate = availableMasters.filter(m => m.defaultShift === "晚班");

        // 🚨 【核心改變：缺人警示偵測】
        if (availableEarly.length < targetEarly) {
            shortages.push({
                date: `${month}/${day} (${weekName})`,
                shift: "早班",
                required: targetEarly,
                actual: availableEarly.length,
                missing: targetEarly - availableEarly.length
            });
        }
        if (availableLate.length < targetLate) {
            shortages.push({
                date: `${month}/${day} (${weekName})`,
                shift: "晚班",
                required: targetLate,
                actual: availableLate.length,
                missing: targetLate - availableLate.length
            });
        }

        // 3. 派發早班
        let earlyCount = 0;
        availableEarly.forEach(m => {
            if (earlyCount < targetEarly) {
                newSchedule[dateStr][m.id] = "早班";
                workCounters[m.id]++;
                earlyCount++;
            } else {
                newSchedule[dateStr][m.id] = "休假";
            }
        });

        // 4. 派發晚班
        let lateCount = 0;
        availableLate.forEach(m => {
            if (lateCount < targetLate) {
                newSchedule[dateStr][m.id] = "晚班";
                workCounters[m.id]++;
                lateCount++;
            } else {
                newSchedule[dateStr][m.id] = "休假";
            }
        });

        masters.forEach(m => {
            if (!newSchedule[dateStr][m.id]) {
                newSchedule[dateStr][m.id] = "休假";
            }
        });
    }

    finalSchedule = newSchedule;
    currentShortages = shortages; // 存入全域變數
    res.json({ success: true, finalSchedule, shortages });
});

app.get('/api/public-masters', (req, res) => {
    const list = masters.map(m => ({ id: m.id, name: m.name, shift: m.defaultShift }));
    res.json(list);
});

app.listen(PORT, () => {
    console.log(`🚀 系統啟動成功！Port: ${PORT}`);
});
app.get('/', (req, res) => {
    res.redirect('/shi-fu.html');
});
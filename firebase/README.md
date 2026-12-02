# Firebase 版部署說明（Cloud Functions + Firestore + Hosting）

這個資料夾是 Arcade 積木學院的 Firebase 版：

| 位置 | 內容 |
|---|---|
| `public/index.html` | 學生網站（自動連到同一個網站的 `/api`） |
| `public/teacher.html` | 教師後台 |
| `functions/` | 班級伺服器（Cloud Function `api`）：發金幣、判斷過關、塔防戰鬥、驗證碼、開放關卡都在這裡算 |
| `firestore.rules` | 網頁不能直接讀寫資料庫，只能透過 `api`（學生沒辦法自己改金幣） |

`public/` 和 `functions/core.js` 是 `python3 tools/build.py` 產生的，不用自己改。

---

## 一、第一次部署

### 1. 建立 Firebase 專案
1. 用**個人 Gmail** 登入 <https://console.firebase.google.com> →「建立專案」。Google Analytics 可以關閉。
   > 學校的 Google Workspace 帳號，常常被管理員禁止「讓所有人呼叫函式」，會導致學生連不上。建議用個人帳號。
2. 左下角「升級」→ 選 **Blaze（即付即用）**，綁定帳單帳戶。Cloud Functions 一定要 Blaze 才能用；一般班級使用量在免費額度內。
3. **設定預算提醒**：<https://console.cloud.google.com/billing> → 預算與快訊 → 建立預算（例如 NT$100），超過時會寄信通知。

### 2. 建立 Firestore 資料庫
Firebase 主控台 → 建構 → **Firestore Database** →「建立資料庫」：
- 位置選 **asia-east1（台灣）**（建立後不能改）
- 選「**正式版模式**」（production mode）

### 3. 在電腦安裝工具（只要做一次）
1. 安裝 **Node.js 22 LTS**：<https://nodejs.org>
2. 打開「命令提示字元」或「終端機」，輸入：
   ```
   npm install -g firebase-tools
   firebase login
   ```
   瀏覽器會跳出 Google 登入，選剛剛建立專案的帳號。

### 4. 下載程式並部署
1. 到 GitHub 儲存庫按「Code → Download ZIP」，解壓縮。
2. 在終端機進入 `firebase` 資料夾（Windows 可以在資料夾空白處按 Shift＋右鍵 →「在終端機中開啟」）：
   ```
   firebase use --add
   ```
   選你的專案，別名輸入 `default`。
3. 安裝伺服器需要的套件，然後部署：
   ```
   cd functions
   npm install
   cd ..
   firebase deploy
   ```
   - 第一次會問要不要啟用 Cloud Build、Artifact Registry 等服務 → 都選 **Yes**。
   - 如果問「保留容器映像幾天」（cleanup policy），輸入 **1**，可以避免儲存費用。
   - 第一次部署約 3–5 分鐘。若出現權限錯誤，等 2–3 分鐘再執行一次 `firebase deploy`。

### 5. 檢查
- 打開 `https://你的專案ID.web.app/api?action=ping`，看到 `"status":"ok","server":"firebase"` 就成功了。
- **學生網址**：`https://你的專案ID.web.app/`
- **老師網址**：`https://你的專案ID.web.app/teacher.html`
- 教師預設帳密 **admin / 8888**，第一次登入後到「設定 → 教師帳號」**立刻修改**。

---

## 二、把 Google 試算表版的資料搬過來（可選）

1. 打開舊的 Apps Script 專案，貼上新版 `backend/Code.gs`（裡面多了 `exportJson`）並儲存。
2. 編輯器上方的函式選單選 **exportJson** → 按「執行」→ 依指示授權（需要建立雲端硬碟檔案）。
3. 你的 Google 雲端硬碟會出現 **arcade-export.json**，下載到電腦。
4. 用 Firebase 版的老師網址登入 →「⚙ 設定」（還沒有班級時直接在首頁）→「📦 從舊伺服器搬資料」→ 選檔案 →「匯入」。

會搬：班級設定、學生帳號密碼、金幣、闖關進度與星等、塔防（波數、血量、塔）、自製遊戲。
不會搬：教師帳密（請在新站重設）、舊的成績紀錄明細（Logs 歷史）。
⚠ 匯入會**取代** Firebase 上現有的班級、學生與作品。學生要用新網址重新登入一次。

---

## 三、之後更新
程式有新版本時，下載新的 ZIP，在 `firebase` 資料夾執行：
```
cd functions
npm install
cd ..
firebase deploy
```
只改網頁時可以只部署網頁：`firebase deploy --only hosting`。資料都在 Firestore，不會因為更新而消失。
學生畫面若還是舊的，按 **Ctrl+F5**。

---

## 四、常見問題

| 狀況 | 處理 |
|---|---|
| 部署時說要升級 Blaze | Cloud Functions 需要 Blaze 方案（見一-1） |
| `/api?action=ping` 出現 403 Forbidden | 帳號所屬機構禁止公開呼叫函式。改用個人 Gmail 建專案 |
| 網頁顯示「連不到班級伺服器」 | 先開 ping 網址檢查；剛部署完可能要等 1–2 分鐘 |
| 第一次打開比較慢（2–5 秒） | 伺服器閒置一段時間後會休眠，第一個請求要先把資料載入，之後就很快 |
| 忘記教師密碼 | Firebase 主控台 → Firestore → `meta` → `admin`，把欄位 `j` 裡的 `"pass":"…"` 改成新密碼，再到主控台 Functions 頁面把 `api` 重新部署（或執行一次 `firebase deploy --only functions`），讓伺服器重新讀取 |

## 五、資料放在哪裡（Firestore）
| 集合 | 內容 |
|---|---|
| `meta/admin` | 教師帳密、驗證碼與登入狀態、資料版本 |
| `classes/{班級代碼}` | 班級設定；底下 `logs` 是成績紀錄 |
| `students/{學號}` | 學生帳號、金幣、進度、塔防 |
| `games/{編號}` | 學生自製遊戲 |

每份文件的完整內容在欄位 `j`（JSON 文字），另外有班級、座號、姓名、金幣等欄位方便在主控台查看。伺服器只讀 `j`。伺服器執行中會把資料放在記憶體裡，**在主控台手動改資料後，一定要重新部署 functions**（`firebase deploy --only functions`），否則會被伺服器記憶體裡的舊資料蓋回去。

## 六、費用與設計說明
- 伺服器設定成**只開一台**（`maxInstances: 1`），所有班級的資料放在記憶體裡排隊處理，只有改過的資料才寫回 Firestore。這樣不會有兩個請求互相覆蓋，也讓 Firestore 讀取次數很少。
- 一個班 30 人上課 2 小時，大約是 3–7 萬次函式呼叫；Cloud Functions 每月前 200 萬次呼叫免費。
- 學生畫面每 8 秒（老師控制模式每 3 秒）向伺服器同步一次。

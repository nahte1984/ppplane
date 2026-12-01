# _plane 後端設定（Firebase）

只用 **Cloud Firestore + 匿名登入**，免費的 Spark 方案就能跑。
（Cloud Storage for Firebase 現在一定要升級 Blaze 方案，所以照片直接以 JPEG 字串存在 Firestore 裡。）

```
planes/{id}   landing spot + small thumbnail → 地圖上列出來的飛機
              lat, lng, heading, roll, km, landscape, c01, c1, thumb, uid, createdAt
photos/{id}   完整的紙張照片（720×1080 JPEG）→ 有人點開攤平時才讀
              img, uid, createdAt
users/{uid}   last → 規則用來限制每人 20 秒才能丟一架
```

隱私：資料庫裡不存使用者自己的位置，只存飛機降落的地點（距離起飛點 5–25 公里、方向隨機）。上傳的是網頁重新畫過的紙張圖，原始照片的 EXIF（包含 GPS）不會跟著上去。

---

## 1. 建立專案

1. 到 <https://console.firebase.google.com> → **新增專案**（Google Analytics 可以不開）。
2. **建構 → Firestore Database → 建立資料庫**
   位置選 `asia-east1`（台灣），以 **正式版模式** 開始。
3. **建構 → Authentication → 開始使用 → 登入方式 → 匿名 → 啟用**。
4. **專案設定（齒輪）→ 一般 → 你的應用程式 → 新增應用程式 → 網頁 (</>)**
   取個名字（例如 `plane`），不用勾 Hosting。把畫面上的 `firebaseConfig` 內容貼到 `_plane/firebase-config.js`。

## 2. 部署規則和索引

### 用 Firebase CLI（推薦）

```bash
npm install -g firebase-tools
firebase login
cd _plane/firebase
firebase use --add          # 選剛剛建立的專案
firebase deploy --only firestore
```

這會一次發布 `firestore.rules`（安全規則）和 `firestore.indexes.json`（查詢索引）。
索引建立要幾分鐘，建好之前「看看別人的紙飛機」會查不到東西。

### 不想裝 CLI 的話（手動）

- **規則**：Firestore → 規則 → 把 `firestore.rules` 整份貼上 → 發布。
- **複合索引**：Firestore → 索引 → 複合 → 建立索引，建兩個：
  - 集合 `planes`：`c01` 遞增、`createdAt` 遞減
  - 集合 `planes`：`c1` 遞增、`createdAt` 遞減
- （選擇性）索引 → 單一欄位 → 新增豁免：`planes.thumb`、`photos.img` 不建索引，省空間。

## 3. 上線前建議

- **限制 API 金鑰**：Google Cloud Console → API 和服務 → 憑證 → Firebase 自動建立的 *Browser key* →
  應用程式限制選「HTTP 參照網址」，加入 `https://nahte1984.github.io/*`（本機測試再加 `http://localhost:*/*`）。
- **已授權網域**：Authentication → 設定 → 已授權網域 → 加入 `nahte1984.github.io`。
- **照片是公開的**：任何人都能丟飛機、也都看得到。規則已經擋掉格式不對、太大、20 秒內連續上傳的資料；
  如果被濫用，可以再開 **App Check**；要刪掉不適當的飛機，到 Firestore 控制台刪 `planes/{id}` 和 `photos/{id}`。
- 一架飛機大約 0.1–0.4 MB，用量在 Firebase 控制台的「用量」頁可以看到。

## 本機測試

ES module 和相機都需要 http(s)，不能直接雙擊開檔：

```bash
cd _plane
python3 -m http.server 8000
# 打開 http://localhost:8000
```

`firebase-config.js` 的 `apiKey` 留空時，網頁會以離線模式執行：一樣可以摺、可以飛，只是看不到別人的飛機，也不會存檔。

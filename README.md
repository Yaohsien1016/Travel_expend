# Travel_expend — 多行程旅遊共享記帳系統

手機與電腦皆可使用的跨平台旅遊記帳工具，支援多行程切換、多幣別即時匯率換算、視覺化圖表統計、旅伴共同編輯、**GitHub (`Yaohsien1016/Travel_expend`) 雲端同步**，以及**自動儲存與一旅程一 Excel (`.xlsx`) 報表匯出**。

---

## 專案檔案結構

- `index.html`：主頁面與響應式介面（手機底部四分頁導覽 + 電腦雙欄儀表板）。
- `js/app.js`：多行程狀態管理、即時/自訂匯率、圖表與明細篩選、旅伴分帳演算法、GitHub REST API 雙向同步與 Excel 匯出核心邏輯。
- `manifest.json`：PWA 設定檔（手機瀏覽器可「加入主畫面」）。
- `trips/index.json`：多行程索引檔。
- `trips/trip_samui_2026.json`：初始範例行程資料檔。
- `excel/`：開啟 GitHub 同步後自動產生，每個旅程對應一個獨立 `.xlsx` 檔案。

---

## 核心功能

1. **多行程切換與總覽儀表板**
   - 頂部導覽列可快速切換不同旅遊行程，或點擊 **「所有行程總覽」** 檢視跨行程總支出、總預算使用率與各旅程比較圖表。
2. **多幣別即時換算與自訂匯率**
   - 內建 14 種常見旅遊幣別並可新增自訂幣別，支援一鍵抓取網路即時匯率、雙向試算器，以及針對單筆消費設定自訂匯率。
3. **視覺化統計與明細篩選**
   - 提供「分類佔比」、「每日趨勢」、「旅伴分擔」三種互動圖表，並支援關鍵字、分類、付款人、幣別、分攤方式、日期區間篩選與排序，且可隨時編輯或刪除明細。
4. **旅遊夥伴共同編輯**
   - 支援「全員均分」、「指定成員均分」與「付款人自付」，自動計算最簡轉帳路徑；多人同時編輯時依 `id` + `updatedAt` + `deletedIds` 智慧合併，不會互相覆蓋。
5. **檔案同步到 GitHub (`Travel_expend`)**
   - 透過 GitHub REST API 直接讀寫倉庫內的 `trips/` 與 `excel/` 資料夾，支援免 Token 唯讀拉取公開倉庫與帶 Token 雙向自動同步。
6. **自動儲存與 Excel 報表匯出（一個旅程一個 Excel 檔案）**
   - 每次異動皆即時自動儲存於瀏覽器本機，並於同步時自動更新 GitHub 上的 `excel/<行程名稱>_<id>.xlsx`；亦可於介面隨時一鍵匯出單一或全部旅程的獨立 `.xlsx` 報表。

---

## GitHub Pages 與手機/電腦共編啟用步驟

1. 將本資料夾所有檔案提交並推送至 GitHub 倉庫 `Yaohsien1016/Travel_expend` 的 `main` 分支。
2. 到 GitHub 倉庫 **Settings → Pages**，將 Source 設為 `Deploy from a branch`（`main` / `/ (root)`）。
3. 開啟 `https://yaohsien1016.github.io/Travel_expend/`，點擊右上角 **「GitHub 同步」**：
   - **Owner**：`Yaohsien1016`（在 GitHub Pages 上會自動帶入）
   - **Repository**：`Travel_expend`
   - **Token**：貼上已授權 `Travel_expend` 倉庫 `Contents: Read and write` 的 Fine-grained PAT。
4. 點擊 **「💾 儲存設定並立即同步」** 即完成連線，之後可使用 **「🔗 複製共編連結」** 傳給旅伴在手機上共同編輯。

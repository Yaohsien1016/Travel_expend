# Travel_expend 旅遊共享記帳

須登入並通過伺服器驗證才能載入帳本。建立者使用 Google 登入，受邀旅伴可用 Google 或訪客身分加入 Cloud Firestore 共編，每個行程獨立授權。旅伴不需要 GitHub 帳號或 Token。部署前請先設定 Firebase，否則網頁將維持鎖定。

## 公開展示與真實帳目

[GitHub Pages 展示頁](https://yaohsien1016.github.io/Travel_expend/) 使用公開原始碼。請勿把真實帳目、旅伴資料、收據或 Token 放進這個公開儲存庫。trips/ 的舊範例已清空，舊版提交紀錄仍可查閱。共編資料透過 Firestore 傳送，不寫入 GitHub。請使用範例資料驗證逐趟權限後再開始正式共編。

## 另建環境時的管理員設定

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立或選擇專案，新增「網頁應用程式」。建議使用獨立專案，避免影響其他應用程式的權限。
2. 在「專案設定 → 一般 → 您的應用程式」找到 SDK 設定，將 apiKey、authDomain、projectId、appId 填入 [js/firebase-config.js](js/firebase-config.js)。只使用網頁用的公開設定。請勿放入 OAuth 用戶端密鑰、服務帳戶或管理員私鑰。
3. 在 Authentication → Sign-in method 啟用 Google 及 Anonymous，選擇支援信箱並儲存。在 Settings → Authorized domains 加入實際網站網域，例如 `yaohsien1016.github.io`，不含 https 或路徑。若要本機測試，另加 localhost。詳見 [Firebase Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)。
4. 在 Firestore Database 建立預設資料庫，選擇正式模式。在「規則」貼上 [firestore.rules](firestore.rules) 全文並發布。若已有資料庫，先檢查既有規則，避免覆蓋其他服務或讓寬鬆的萬用規則開放存取。GitHub Pages 不會自動發布資料庫規則。
5. 將本目錄的 index.html、js/ 和 manifest.json 一起部署到 HTTPS 網站。GitHub Pages 可使用 main 分支的根目錄。開發時可在此目錄執行 `python -m http.server 8000`，瀏覽 http://localhost:8000/ 。直接雙擊 HTML 無法完成 Google 登入。

## 如何共編

使用 Google 登入後按「＋」建立行程，或從總覽複製行程。兩者都直接建立私人雲端帳本，成功後切換至新行程。未登入、訪客或離線時不會自動改存本機。舊的本機帳本仍可使用，下列本機轉共編步驟只適用於這些舊帳本。

1. 建立者選擇本機行程，按「登入與共編」並使用 Google 登入。回到該行程，按「邀請旅伴」，填寫旅伴稱呼。稱呼只方便辨認，不驗證收件者身分。勾選 1 至 5 個要分享的旅程，預設只選目前行程。只有自己建立的共編行程及本機行程可選。已共編的行程沿用原帳本，勾選本機行程會分別建立雲端副本。只會上傳勾選的本機行程，包含歷史消費、備註、匯率及分帳名單。
2. 將產生的連結私下交給一位旅伴。有效期約七天，先登入並成功使用的人取得權限。每位旅伴請建立不同的連結。受邀人一次取得所有勾選旅程的編輯權，未勾選的旅程不會新增權限，也不會撤銷之前已授予的權限。若要調整已發送的連結，請先作廢原連結，再重新勾選。
3. 旅伴在一般瀏覽器開啟連結，選擇 Google 登入或「以訪客加入」。訪客登入僅保留在目前分頁，關閉分頁、登出或換裝置後需重新邀請。請避免無痕模式及通訊軟體內建瀏覽器。若已登入，會以目前帳號加入。可從行程下拉選單切換到「☁ 共編」帳本。記帳者暱稱與付款人可另行選擇，兩者都不決定存取權限。
4. 修改後等候「已同步」。共編修改需要網路，待送出的變更暫存在該分頁，請勿在同步完成前關閉。登出後隱藏共編行程，本機備份仍留在該裝置。
5. 建立者選取共編行程，打開「登入與共編」的「存取管理」，可編輯分帳旅伴名單、修改邀請稱呼、作廢整個待領連結、按旅程停用或恢復已加入者。邀請到期不會移除成員。移除分帳姓名不會停用登入權，停用也不會收回已下載的副本。

## 帳號與旅程存取

- 暫時停用後可以恢復。選「從本旅程移除」會解除這一趟的成員資格，需使用新的邀請才能重新加入，其他行程不受影響。
- 「登入與共編 → 刪除我的記帳帳號」只供本人操作。Google 使用者須重新驗證。確認畫面會列出要永久清除的自建雲端帳本，請先匯出備份。輸入「刪除帳號」後，其他旅伴也會失去這些帳本。已匯出的檔案或其他裝置上的副本不會被收回。
- 此操作會清除自己的成員資格及發出的邀請，並刪除本服務的 Firebase 登入帳號。Google 帳號、瀏覽器本機帳本及其他人建立的旅程和歷史消費保留。已關閉行程只保留不可重用的識別碼與關閉狀態。其他人的成員索引及邀請仍可能包含舊識別碼。
- Firestore 清除和 Firebase Authentication 刪除分兩階段進行。若登入帳號刪除失敗，請在原瀏覽器重試，已清除的帳本無法復原。

## 資料與舊版遷移

- [js/app.js](js/app.js) 保留本機記帳、分帳、圖表、匯率、JSON 與 Excel 匯入匯出。本機資料依登入者 UID 區分。未綁定帳號的舊資料 te_multi_trip_store_v2 及 ww_travel_expend_cache 保留原處，不會自動顯示或上傳。請從先前匯出的個別行程 JSON 還原。本機儲存沒有加密，共用電腦請使用獨立的瀏覽器設定檔。本機版和共編副本各自獨立，請避免兩邊同時記帳。
- 舊 GitHub 遠端檔案不會自動遷移。若最新資料只在 GitHub，請先下載 trips/ 下的個別行程 JSON，從共編視窗匯入，再建立共編副本。舊版自動上傳 Excel 已移除。既有 GitHub 檔案及提交歷史的公開狀態不會改變。
- 新版不再讀取舊 PAT。確認舊版停用後，可在 GitHub 撤銷舊 PAT，並在瀏覽器的網站儲存空間中只移除 te_github_config_v2，請保留帳本資料。
- [js/cloud.js](js/cloud.js) 使用 Firebase Auth（Google 和訪客登入均以分頁保存）與 Firestore 即時監聽。每趟行程一份文件，受 Firestore 單份文件大小限制。不同消費依 ID 合併，刪除優先，同一筆修改及行程設定依裝置更新時間決定。旅伴可編輯消費及旅程設定，只有建立者可改分帳名單、邀請及管理存取權。
- 權限由 [Firestore 規則](https://firebase.google.com/docs/firestore/security/rules-conditions) 控制。加入時透過[交易](https://firebase.google.com/docs/firestore/manage-data/transactions)同時標記邀請已使用及建立成員紀錄。

## 驗收

執行 `node test-privacy.cjs` 驗證未登入、驗證失敗、登出及帳號隔離。執行 `node test-cloud.cjs` 可模擬前端建立邀請、加入、重複使用、資料隔離和消費合併。模擬測試不會連到 Firebase，亦不驗證規則。發布前另用兩個瀏覽器設定檔及不同 Google 帳號，確認能邀請、各新增一筆消費、重新整理後雙方都看到兩筆。確認第三個帳號無法重用連結，未邀請的行程不會出現，登出後看不到共編帳本。

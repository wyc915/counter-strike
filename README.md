# 廢城撤離 FPS

```bash
npm install
npm run dev     # 本機開發
npm test        # 彈道、武器與對局邏輯測試
npm run build   # 輸出 dist/，Vercel 會自動辨識 Vite
```

操作：WASD 移動、Shift 衝刺、空白跳、C 蹲、左鍵射擊、右鍵瞄準、R 換彈、B 切換單發／全自動、滾輪或 1–4 換槍、E 撿槍與救援。

多人：建立房間後把 5 碼房號給朋友。遊戲資料由玩家之間以 WebRTC 直連；交換連線資訊預設使用 PeerJS 公用伺服器，可用環境變數 `VITE_PEER_HOST`、`VITE_PEER_PORT`、`VITE_PEER_PATH` 改成自架。本機測試可用兩個分頁開 `/?net=tab`。

素材：人體與衣物基底為 MakeHuman CC0 資產，由 `tools/bake_humans.py` 轉出；槍枝、城市、貼圖與音效皆由程式產生。

設計文件：`docs/superpowers/specs/2026-12-26-fps-design.md`

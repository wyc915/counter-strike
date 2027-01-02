# 廢城撤離（Ruined City Evac）

```bash
npm install
npm run dev     # 本機開發
npm test        # 彈道、武器與對局邏輯測試
npm run build   # 輸出 dist/，Vercel 會自動辨識 Vite
```

操作：WASD 移動、Shift 衝刺、空白跳、C 蹲、左鍵射擊、右鍵瞄準、R 換彈、B 切換單發／全自動、滾輪或 1–4 換槍、5 球棒、E 撿槍與救援、Q 使用急救箱、M 大地圖、F 手電筒。左上角有小地圖。

瞄準鏡：M4A1、AKM、SCAR 17S 與 KRISS Vector 都有紅點與全像兩種。掉落時隨機，有三成機率沒有；按 T 切換瞄準鏡與機械瞄具。設定在 `src/core/sights.ts`。Boss 只掉一把槍，狙擊槍與機槍機率各半。

場景 400×440 m，是虛構的美國小鎮「哈洛溪鎮（Harlow Creek）」：中央是鎮公所、主街商店、教堂、加油站與汽車旅館，四周是松谷營地、卡佛鋸木廠、信號山、米勒碼頭、道森貨運場、惠特克農場、楓林社區與林肯小學、達爾頓哨站。街道、房舍與地名的布局資料在 `src/core/town.ts`，地形高度與路面在 `src/core/land.ts`，房舍與周邊配置在 `src/core/wild.ts`；各場所的室內陳設在 `src/core/venues.ts` 與 `src/core/civics.ts`（學校、鎮公所、洗衣店、理髮店與修車廠），屋外陳設在 `src/core/grounds.ts`；哨站槍好但怪物多。

地圖（`src/game/map.ts`）仿復古鄉村測繪圖，依實際道路、河流、地形、樹林與房舍完整繪製，附圖例與比例尺。撤離模式會標出自己與隊友，但不標逃生點；對戰模式只標自己與安全區。

急救箱撿起後會存在身上（滿血也能撿），按 Q 花 2 秒使用，回復 45 點生命；使用中不能開槍，再按一次 Q 取消。

護甲：初級 50、高級 100，走過去就穿上，一次只能穿一套，受到攻擊時先扣護甲再扣生命（安全區外的失血直接扣生命）。高級一定換掉初級；其餘只在地上那件護甲值較高時才換。數量約為急救箱的一半，三成是高級；規則在 `src/core/sim.ts` 的 `ARMOR`、`wants` 與 `VEST`。

多人玩法由房主在房間裡選：

- **一起撤離**：合作對抗怪物，抵達逃生點。只有一個人時，手槍與霰彈槍改由一般怪掉落（最多連續 10 隻必出一把），菁英只掉其他槍；規則在 `src/data/monsters.ts` 的 `COMMON_DROPS` 與 `COMMON_GUN`。
- **據點防守**（單人也能玩，在首頁的「任務」選）：守住無線電撐過 10 波，據點每場隨機（惠特克農場、鎮公所、達爾頓哨站）。無線電耐久 1500，按住 E 每秒修 20；第一波前準備 45 秒，之後每波間隔 30 秒，全員在無線電旁按 E 可提前開始。怪物預設攻擊無線電，玩家在 12 m 內或開槍打中才會引開牠們；已走到無線電旁的怪物要打中才會轉向。武器箱的衝鋒槍、霰彈槍、步槍三選一，每波結束發補給。沒被救起的人下一波開始時回到據點。波次、數量與補給在 `src/core/defend.ts`，完整規則見 `docs/superpowers/specs/2027-01-02-defend.md`。
- **互相對戰**（至少 2 人）：沒有怪物，各自在遠處出生，開場只有球棒；長槍 16 種各一把、手槍 3 種各兩把，共 22 把，只放在屋內且一間最多一把。警局、教堂、學校、鎮公所等 11 處重點建築一定有長槍，另有 2 把長槍在其他商店或倉庫，住宅抽 9 間放 6 把手槍與 3 把長槍；手槍只出現在住宅。出生點 45 m 內一定有槍；另有 120 盒子彈、38 個急救箱與 19 件護甲，屋內與路上各半，林間小路較少。倒下即淘汰並掉落身上的裝備，活到最後的人獲勝。安全區分 5 段縮小，開場 3 分鐘後開始，15 分 30 秒縮到 0；圈外每秒扣 1.5 到 14 點生命，越後面扣越多。規則在 `src/core/sim.ts`（`Rules`）與 `src/core/zone.ts`。

多人：建立房間後把 5 碼房號給朋友。遊戲資料由玩家之間以 WebRTC 直連；交換連線資訊預設使用 PeerJS 公用伺服器，可用環境變數 `VITE_PEER_HOST`、`VITE_PEER_PORT`、`VITE_PEER_PATH` 改成自架。本機測試可用兩個分頁開 `/?net=tab`。

素材：人體網格與骨架為 MakeHuman CC0 資產；皮膚、衣服、鞋、頭髮、牙齒照片來自 npm 套件 `ara3d-data` 收錄的 MakeHuman CC0 資產。兩者由 `python3 tools/bake_humans.py <makehuman 的 data 目錄> <ara3d-data 的 assets 目錄>` 轉成 `src/assets/`，再用 `python3 tools/slim_humans.py` 只留遊戲用得到的部分。

隊員外觀：歐裔、非裔、東亞、南亞（男）與拉丁裔（女）共 8 種，四男四女，設定在 `src/actors/squad.ts`，頭飾在 `src/actors/gear.ts`。每場以種子洗牌，單人隨機一種，多人（上限 8 人）不重複。臉型、皮膚、眉毛與髮型同樣來自上述 MakeHuman CC0 資產；齊瀏海短髮為 Margaret Toigo 的 CC0 社群作品。

怪物模型（皆已修改並重新對應骨架，不使用原附動畫）：

| 怪物 | 原作 | 作者 | 授權 | 修改內容 |
|---|---|---|---|---|
| 感染者 A | [Zombie (Rigged & Animated)](https://sketchfab.com/3d-models/zombie-rigged-animated-131688807ad444609ed9b2ed572dc4aa) | Aiden Studios | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、重繪貼圖、加上褲子 |
| 感染者 B | [Terrifying Undead Zombie](https://sketchfab.com/3d-models/terrifying-undead-zombie-realistic-zombie-4f5bfee027d548839298d067a9181b68) | Sho 80 | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、重新展開貼圖、補上骨架 |
| 奔跑者 | [ManThing](https://sketchfab.com/3d-models/manthing-afad51522f28489aa4ce7f50caf0cf66) | shedmon | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、重繪貼圖 |
| 爬行者 | [Animated Injured Zombie Crawling Loop](https://sketchfab.com/3d-models/animated-injured-zombie-crawling-loop-92e32f2303fa4a339590c243fd6c505a) | LasquetiSpice | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 重繪貼圖、修改衣著；頭部換成自行雕塑的模型 |
| 噴吐者 | [Zombie Hazmat](https://sketchfab.com/3d-models/zombie-hazmat-49b3b4307f6a4d2386fdb02354158d04) | LxNazarov | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 重繪貼圖；臉改用「脹裂肚皮」款的頭 |
| 自爆者 | [Mutant](https://sketchfab.com/3d-models/mutant-849ce817170d42f7adc9c5d8a4b983b4) | Deko | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 身軀改為腫脹、加上膿囊、重繪貼圖 |
| 跳躍者 | [Creature \[Rigged\]](https://sketchfab.com/3d-models/creature-rigged-06d2b90a1e24471283f6aaac748db1c9) | Fridge | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、重繪貼圖；頭部換成自行雕塑的模型 |
| 裝甲巨漢 | [Bloodthirsty Zombie Monster](https://sketchfab.com/3d-models/bloodthirsty-zombie-monster-313d82df029e49afb6d4ebc6ac00bc16) | ItsKrish7 | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、重新展開貼圖、扳直站姿並補上骨架、加上護甲與頭盔 |
| 伐木巨漢 | 本專案自行雕塑 | — | — | `python3 tools/sculpt_axeman.py 2048` 產生身體、頭、長髮與斧頭 |
| 感染者（男、女居民） | 本專案自行雕塑 | — | — | `python3 tools/sculpt_resident.py 1 2048`、`python3 tools/sculpt_resident.py 2 2048` |
| 殭屍犬 | 本專案自行雕塑 | — | — | `python3 tools/sculpt_hound.py 2048` |
| 奔跑者（蒼白） | 本專案自行雕塑 | — | — | `python3 tools/sculpt_husk.py 2048` |
| 殭屍牛 | 本專案自行雕塑 | — | — | `python3 tools/sculpt_cow.py 2048` |
| 殭屍鱷 | 本專案自行雕塑 | — | — | `python3 tools/sculpt_croc.py 2048` |
| 裂爪 | 本專案自行雕塑 | — | — | `python3 tools/sculpt_ravager.py 2048` |
| 暴君 | 本專案自行雕塑（手腳取自專案內的 CC0 人體） | — | — | `python3 tools/sculpt_tyrant_body.py 2048` 產生身體與頭（頭的造型在 `tools/sculpt_tyrant.py`）；只改綁定用 `--bind`。先前使用的 [Zombie Bind Hunter](https://sketchfab.com/3d-models/zombie-bind-hunter-9452e825662c43d2aeb6bd9c893f8708)（KIFIR，[CC BY-NC 4.0](http://creativecommons.org/licenses/by-nc/4.0/)）備份在 `tools/orig/`，遊戲不再載入 |

暴君已改為自行雕塑，沒有非商業限制。`tools/orig/` 另存有暴君舊模型的備份，**該備份限非商業使用**，不會打包進遊戲；若要營利並一併散布原始碼，請先移除。

噴吐者有三種外觀隨機出現：防護衣版為轉入的模型，另外兩種（脹裂肚皮、吊帶工裝）由 `python3 tools/sculpt_spitter.py 2 2048`、`python3 tools/sculpt_spitter.py 3 2048` 自行雕塑，之後同樣執行打包與烘焙。

伐木巨漢（原名持斧工人）也有三種外觀：長斧版如上表；電鋸、鋸木刀兩種由 `python3 tools/sculpt_lumber.py 2 2048`、`python3 tools/sculpt_lumber.py 3 2048` 雕塑身體與頭，工具與安全帽在 `src/actors/tools.ts`。

自行雕塑的新怪物一種一檔：外觀、動作與命中範圍在 `src/actors/beasts/<名稱>.beast.ts`，叫聲配方在 `tools/voices/<名稱>.py`，數值與出現比例在 `src/data/monsters.ts`。模型還沒完成的怪物請列在 `PENDING`，就不會生成，也不會出現在怪物資料裡。每場的首領由種子在暴君與裂爪之間決定。

轉入方式：噴吐者用 `node tools/import_monster.mjs <來源.glb> spitter 1.78 suit,head`（只留 suit；臉由 `src/actors/monsters.ts` 的 `face` 借用 spitter2 的頭），其餘用 `python3 -I tools/import_monsters.py <GLB 目錄> [怪物…]`，之後依序執行 `node tools/pack_ext.mjs`（無損壓縮網格）與 `node tools/bake_maps.mjs [怪物…]`。爬行者與跳躍者的頭分別由 `python3 tools/sculpt_crawler.py <轉入後的網格目錄>`、`python3 tools/sculpt_leaper.py <轉入後的網格目錄>` 以距離場雕塑產生，需在 `pack_ext` 之前執行。

人物貼圖（血跡、傷口、破損、迷彩）是事先烘焙好的圖檔。改了 `src/actors` 的外觀參數或著色器後，執行 `node tools/bake_maps.mjs [角色…]` 重新產生；忘記時開發模式的 Console 會警告。不要改回執行時計算：Windows 的 Direct3D 編譯那些著色器要數分鐘。血跡、傷口、破損、迷彩、槍枝、建築主體、車輛、招牌皆由程式產生。

車輛模型（皆為 CC BY 4.0，須保留作者標示）：

| 車輛 | 原作 | 作者 | 授權 | 修改內容 |
|---|---|---|---|---|
| 四門轎車（方頭） | [Negotiator '80](https://sketchfab.com/3d-models/negotiator-80-low-poly-model-892b2684fb37442299bfad9222cf331c) | Daniel Zhabotinsky | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 旅行車 | [Fairheaven SW '84](https://sketchfab.com/3d-models/fairheaven-sw-84-low-poly-model-aa0becb6e854422596cac6b21bf79787) | Daniel Zhabotinsky | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 木紋旅行車 | [American 80s Station Wagon](https://sketchfab.com/3d-models/american-80s-station-wagon-low-poly-model-680e4ad1090f4e738bbd46e618f3a01f) | Daniel Zhabotinsky | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 四門轎車（圓頭） | [88 American Sedan](https://sketchfab.com/3d-models/88-american-sedan-low-poly-model-8509a7f82665442592627940b7a1cfab) | Daniel Zhabotinsky | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 燒毀的車（兩款） | [Burned-out Cars](https://sketchfab.com/3d-models/burned-out-cars-701066df6b914fd08318524c7ccd96a7) | Renafox | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖、壓暗 |
| 警車 | [Free Burned Police Cars](https://sketchfab.com/3d-models/free-burned-police-cars-ad16f7085cb047b494997cf9efed5059) | Renafox | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 廂型車 | [Graffiti Van Template](https://sketchfab.com/3d-models/graffiti-van-template-4173eae412ce49d68edaa543dd92b0c2) | Renafox | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 撞毀的轎車 | [Crashed Abandoned Car](https://sketchfab.com/3d-models/crashed-abandoned-car-game-ready-66ef51a84c9843dda53bf0b4b9020011) | Rashad Ibrahimli | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 撞毀的皮卡 | [Crashed Abandoned Truck](https://sketchfab.com/3d-models/crashed-abandoned-truck-game-ready-1e9afcb999814bcfa2ea27b22df14059) | Rashad Ibrahimli | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 送貨車 | [van realistic abandoned PBR low poly](https://sketchfab.com/3d-models/van-realistic-abandoned-pbr-low-poly-e6d6f69a2bf748789f60066ffa9371a6) | mortalityrexotable | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖 |
| 校車、市區公車 | [School Bus](https://sketchfab.com/3d-models/school-bus-a959ee8ce17d434f9fdbc93cad199a21) | Macaroni | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、合併貼圖、重新上色 |

由 `node tools/cars.mjs <來源資料夾>` 打包成 `src/assets/scene/cars.glb`（近景與遠景各一份）；車款與碰撞尺寸在 `src/core/cars.ts`，車漆、鏽斑、灰塵與玻璃裂痕在 `src/world/vehicles.ts` 即時疊上。蓋布的車來自 Poly Haven（CC0）。

彈孔與命中音效：子彈先對碰撞盒找到物件，再由 `src/world/skin.ts` 對看得見的網格求落點與材質，分成石材、木頭、金屬、玻璃、軟物、泥土六種，彈孔樣式在 `src/world/effects.ts`，塵煙與碎屑在 `src/game/impact.ts`，聲音是 `src/audio.ts` 的 `impact`。新增場景材質時要在 `cityview.ts` 的 `SURF` 或 `surfOf` 補上種類，否則子彈會穿過或判成石材。

家具與日用品（`src/assets/scene/home.glb`，約 110 件）：櫃、桌、椅、床頭櫃、書架、貨架、電視、收銀機、廚具、餐具、罐頭、書、時鐘、畫、盆栽、工具、花園擺設等來自 Poly Haven（CC0，GitHub `zuujis-cc0/polyhaven-models-*`）；下列為 CC BY 4.0，須保留作者標示：

| 用途 | 原作 | 作者 | 授權 | 修改內容 |
|---|---|---|---|---|
| 床（鐵架） | [Old Bed](https://sketchfab.com/3d-models/old-bed-0966660311b8474784a38eb1c22a8650) | Memorie | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 床（單人） | [Dirty Bed](https://sketchfab.com/3d-models/dirty-bed-cd4d7e34d80b4ef5839a56e6428ec62b) | NguoiDaiViet | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 衣櫃 | [cupboard wooden Rusty](https://sketchfab.com/3d-models/cupboard-wooden-rusty-75c17379bc254aafa3b77f8538e50431) | AnishRoyalinc | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 高櫃 | [Old Wooden Cabinet](https://sketchfab.com/3d-models/old-wooden-cabinet-919f4e79b11d4feca575fdc9213109dd) | THunter | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 冰箱 | [Rusty Old Fridge](https://sketchfab.com/3d-models/rusty-old-fridge-3fa1ee3896144e989bdaf3b31070561b) | DonislavTodorov | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 冷藏展示櫃 | [Commercial Fridge](https://sketchfab.com/3d-models/commercial-fridge-2174e1e4f1f24f1a95aa110ee060f473) | Sean Thomas；經 Eric Chadwick／Darmstadt Graphics Group 改作（Khronos glTF-Sample-Assets 的 CommercialRefrigerator） | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 瓦斯爐 | [Old Gas Stove](https://sketchfab.com/3d-models/old-gas-stove-a0edeb5ad4c243fb85e67756ad646f45) | sergeilihandristov | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 沙發 | [Old Sofa](https://sketchfab.com/3d-models/old-sofa-3fe7ed15c42e48b8820792e8cef64f93) | glezova | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 浴缸 | [Bath](https://sketchfab.com/3d-models/bath-0ce49e1c745e40eda529a63f2781927a) | AmongModels | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 馬桶 | [Old toilet](https://sketchfab.com/3d-models/old-toilet-5682d84f1f6f4d7cbdbab28878cd8819) | Oliverdude31089 | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 洗手臺 | [Rustic Sink](https://sketchfab.com/3d-models/rustic-sink-9004f61e76194c349c22065ce8beb6a5) | Evil Crumb | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 掛衣架 | [Old coat rack](https://sketchfab.com/3d-models/old-coat-rack-f7125e65dd004381aa3e9882ef74e963) | Ehnri | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 地毯 | [an old Soviet carpet](https://sketchfab.com/3d-models/an-old-soviet-carpet-709e10803c9344f1822c9133a22f07fc) | mirleon | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |
| 腳踏車 | [Old Bicycle](https://sketchfab.com/3d-models/old-bicycle-17ab00cb733443a2b552a2b620a68087) | Tidominer | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | 減面、縮放、合併貼圖 |

各場所的專用器物（`src/assets/scene/venue.glb`，約 60 件：燭台、聖杯、雕像、馬具工具、鐵床、儀器、軍箱、課桌椅、理髮椅等）全部來自 Poly Haven（CC0），用同一支工具加上第四個參數 `venue` 打包。祭壇、管風琴、馬廄、鋸台、控制臺、鹿角、行軍床、彩繪玻璃與乾草貼圖等是程式建模（`src/world/fixtures.ts`，尺寸在 `src/core/fixtures.ts`），各場所怎麼擺在 `src/core/venues.ts`。

由 `node tools/home.mjs <Poly Haven 資料夾> <其他模型資料夾>` 打包，同時寫出尺寸表 `home.json`。每種家具有哪些款式、碰撞尺寸與可放東西的平面在 `src/core/furniture.ts`；房間怎麼擺在 `src/core/rooms.ts`；桌上、架上放什麼在 `src/world/homely.ts`。各種主題擺設（放映組、雕像、吊燈、腳踏車等）在 `src/core/keepsakes.ts`。個別模型太細時用 `node tools/slim.mjs <模型包> <模型名=面數> …` 單獨減面。

清晨與半夜（`src/world/daylight.ts`）：在首頁選好，進場後不能換；多人時由房主決定。清晨的天空、霧色、水面倒影與光束共用同一份雲層公式，陽光只從雲的破口灑下來；切換集中在 `CityView.setHour()`，光束在 `src/render/post.ts`。

場景素材（`src/assets/scene/`）：牆面、地面、鐵件等表面掃描與窗門、消防梯、垃圾袋、木箱等模型來自 Poly Haven（CC0，取自 GitHub `zuujis-cc0/polyhaven-*`）；落葉、紙箱、人孔蓋、塗鴉、漏水痕跡貼花來自 ambientCG（CC0，取自 `zuujis-cc0/ambientcg-*`）。由 `tools/scene_assets.mjs`、`tools/scene_textures.py` 打包。

地被植物：`flora.glb`（蕨、蕁麻、蒲公英、毛茛、酸模、莎草、草叢、灌木、石楠、苔石、枯枝、樹皮，共 12 種 40 個造型）來自 Poly Haven（CC0，GitHub `zuujis-cc0/polyhaven-models-nature*`），由 `node tools/flora.mjs <來源資料夾>` 去背、減面並打包；哪裡長什麼寫在 `src/world/forest.ts` 的 `grows()`。

樹木：松、枯松、冷杉、橡、白蠟、樺與枯木共 16 款造型，由 `src/world/trees.ts` 建模，哪裡長哪一種由 `species()` 決定。枝葉與樺樹皮來自 ez-tree（MIT，授權文字在 `src/assets/scene/LICENSE-ez-tree.txt`），冷杉小枝、常春藤葉（LeafSet019、LeafSet017）與橡樹皮（Bark001）來自 ambientCG（CC0），松樹皮（pine_bark）來自 Poly Haven（CC0），由 `tools/tree_textures.py` 處理。

樹下地面：`floor.webp`（松針、落葉、苔蘚、河床礫石）由 `tools/floor_textures.py` 用 Poly Haven 的 forest_leaves_03／04、forest_ground_04 與 ambientCG 的 Ground003、PineNeedles001、LeafSet012／030（皆 CC0）合成；鋪在哪裡由 `src/world/terrain.ts` 的 `canopy()` 依每棵樹決定。

河流：深度由 `src/core/land.ts` 的 `channel()` 決定，由岸邊漸深到河心 0.88 m（及腰），玩家與怪物都能涉水，過膝後速度減半（`drag()`）。水波公式在 `src/world/flow.ts`，河面（`water.ts`）與後製倒影共用；漂葉 `drift.webp` 取自 ambientCG 的 LeafSet012／030（CC0），由 `tools/floor_textures.py` 產生。

城外素材：`wild.glb`（石頭、倒木、營地用品等）與森林地面、草地、樹皮貼圖來自 Poly Haven（CC0）；貼圖由 `tools/wild_textures.py` 處理，樹木、房舍、農具與碼頭由程式建模。

音效行為（`src/audio.ts`）：隊友的槍聲隨距離由近距離錄音漸變到遠距離錄音，越遠越悶、回音越重，並依音速延遲；中間隔著建築時更悶。腳步依角色與怪物種類各不相同，自己與隊友蹲、走、跑力道不同。打中頭部有專用提示音，頭盔為金屬聲。

怪物叫聲（`src/assets/snd/beasts.*`）：每種怪物有閒晃、發現、出手、中彈、倒下五種情緒，各 2–3 段。素材為 OpenGameArt 的 CC0 作品「Zombies Sound Pack」「Monster Sound Pack, Volume 1」「80 CC0 creature SFX」；殭屍犬另用「Dog barking mono」（Brandon Morris／HaelDB）、「Dog sounds」（pauliuw）、「Dog Growl」（bonebrah）與 qubodup 的狗叫錄音，殭屍牛另用「[Sci-Fi Aliens and Cows Pack](https://opengameart.org/content/sci-fi-aliens-and-cows-pack)」（qubodup）與「[Yak Imitation](https://opengameart.org/content/yak-imitation)」（AntumDeluge），同為 CC0。由 `python3 -I tools/monster_sounds.py <三包錄音的目錄>` 變速疊合。何時出聲在 `src/world/creatures.ts` 的 `speak`。

怪物的陳舊與髒汙（褪色、霉斑、積垢、泥、乾血、灰）是共用的一層，寫在 `src/actors/imported.ts` 的 `aged`，各怪物的份量在 `src/actors/monsters.ts` 的 `age`；改完要重新烘焙。

槍聲與換彈聲（`src/assets/snd/`）：真槍錄音，來自 The Free Firearm Sound Library（CC0，GitHub 鏡像 `buddingmonkey/FreeFirearmsSFXLibrary`），由 `python3 -I tools/gun_sounds.py <Master Tracks 目錄>` 混音打包；庫中沒有的槍以同口徑或相近槍枝代替（Glock 17→Walther PPQ、MP5→Carl Gustav M45、M249→AR-15、870→Benelli Nova／Winchester Model 12、Desert Eagle→1911 加步槍、M82A1→.30-06 降頻；SCAR 17S、AUG、Groza、Vector、AWM、Kar98k、MG3 也是由相近槍枝混音調高低；M10、P90、F2000 與 Stakeout 沒有另外打包，由 `src/audio.ts` 的 `KIN` 借用 Glock 17、MP5、AUG、870 等錄音調整音高）。其餘音效由程式合成。

音樂（`src/assets/music/`）：皆為 OpenGameArt 的 CC0 作品。主畫面「Tragic ambient main menu」、遊戲中「Post Apocalyptic Wastelands」（Juhani Junkala）、首領戰「Boss Fight」（Snabisch）。由 `python3 -I tools/music.py <原檔目錄>` 做成無縫循環；切換規則在 `src/music.ts` 與 `src/game/game.ts` 的 `hunted`。

火與煙（`src/world/smoke.ts`）：火焰連續圖與煙團受光圖由 `python3 tools/fire.py` 模擬產生，不含外部素材。煙火與積水反射都在 `src/render/post.ts` 以半解析度計算；反射只在高畫質開啟。

選單貼圖（`src/assets/ui/`）由 `tools/ui_textures.py` 以上述場景素材合成；標題用 Noto Sans TC（SIL OFL）。遊戲圖示在 `public/`：`icon.svg` 為原稿，PNG 由它輸出。

斷肢：規則在 `src/core/limbs.ts`（耐久比例為 `monsters.ts` 的 `limb`），切割與血肉斷面在 `src/actors/gore.ts`，所有共用骨架的怪物自動適用。展示間的「斷肢」可逐一檢視。

介紹頁（`src/intro.ts`）：打開網址先看到文字與圖片，按「進入遊戲」才下載並啟動遊戲（`src/main.ts`），手機也能看。槍枝與怪物的圖片改模型後執行 `node tools/intro_shots.mjs [名稱…]` 重拍；場景照 `src/assets/intro/scene_*.webp` 為遊戲內截圖。

語言：首頁右側選單切換中文／英文，預設中文，會記住選擇。程式裡一律寫中文並用 `tr()` 包起來，英文放在 `src/lang/en.ts`；漏翻、多餘或代入位置不符時 `tests/lang.test.ts` 會失敗。中英文標題圖由 `tools/ui_textures.py` 產生。

效能：首頁下方可選低、中、高三種畫質（設定在 `src/render/quality.ts`），或在網址加 `?low`、`?medium`、`?high` 暫時指定。

| | 低 | 中 | 高 |
| --- | --- | --- | --- |
| 起始解析度 | 約 1280×720 的像素量 | 視窗大小 | 最多 1.5 倍 |
| 反鋸齒 | 無 | 2 倍 | 4 倍 |
| 路燈影子、環境遮蔽 | 無 | 有 | 有 |
| 積水反射 | 無 | 無 | 有 |
| 大張貼圖 | 縮半 | 原尺寸 | 原尺寸 |

三種畫質在掉幀時都會再自動降低解析度。

遊戲中的選單：Esc 或 Tab 開啟，再按一次返回。左邊是自己的角色（可拖曳旋轉），右邊是身上的武器，依種類排列、同種類由弱到強，點一下就換到手上；單人時遊戲會暫停，連線時不會。程式在 `src/game/camp.ts`。瀏覽器規定按 Esc 後約 1 秒內不能重新鎖定滑鼠，所以返回後第一次按鍵或點擊才會鎖住。

試射場：廢棄室內靶場，鋼靶由近到遠排成一直線（5、10、15、25、50、75、100、150、200 m），命中後顯示距離、偏離靶心、速度與動能。19 把槍都能直接換，滾輪依序切換、1–7 選種類（7 為球棒）（重按換同類下一把）；Tab 或 Esc 開啟選槍畫面，可點選任一把或返回槍枝選單。備彈不限。起點身後有全身鏡，可檢查握槍與換彈：V 隱藏手上的槍，C 依序切換 8 種外觀；Tab 或 Esc 的畫面也能直接點選角色，會記住上次選的。選單大頭照由 `node tools/portraits.mjs` 產生。

檢視握槍與動作：主選單「槍枝與怪物展示間」→ 選槍 →「握持與動作」，可射擊、換彈、拖曳換彈進度、慢動作與切換第一人稱；怪物分頁可看走動、攻擊、倒地。

設計文件：`docs/superpowers/specs/2026-12-26-fps-design.md`

自動檢查：每次 push 或開 PR，GitHub Actions 會跑測試、型別檢查與打包（`.github/workflows/ci.yml`）。Vercel 部署前也會先跑測試（`vercel.json`），沒通過就不會上線，正式站維持上一版。

## 更新紀錄

只列玩得到的改變；更早的版本請看提交紀錄。

### 1.22.1

- 按下「進入遊戲」後更快看到首頁，場景也更早載入完成；第二次開啟會再快一些。
- 載入時顯示目前的步驟與進度。

### 1.22.0

- 新增介紹頁：打開網址先看玩法、怪物與槍枝的介紹和圖片，按「進入遊戲」才開始載入遊戲，手機也能看。

### 1.21.1

- 殭屍牛與電鋸巨漢更省效能，遠處的怪物掛件也一併簡化，近看外觀不變。
- 樹林裡的小路燈不再被松樹枝葉埋住。

### 1.21.0

- 新增「據點防守」任務：守住無線電撐過 10 波，單人與多人都能玩，據點每場從惠特克農場、鎮公所、達爾頓哨站隨機選一處。
- 首頁可選任務（撤離或據點防守），多人房間的玩法也加入據點防守。
- 展示間把同類怪物合成一項，可切換款式：感染者、奔跑者、噴吐者、殭屍動物；女居民與兩款胖子噴吐者也能看到了。
- 蒼白款奔跑者改為全速奔跑，血量由 160 降為 110。
- 防護衣款噴吐者換了一張臉。
- 修正怪物找路時想穿過鐵絲網而卡住。

### 1.20.0

- 清晨的影子不再是一片黑：路面與草地的陰影裡看得到天空的反光。
- 月亮看得到表面的明暗紋路，不再是一團白光；遠方的山改成自然起伏的山稜。
- 河岸多了濕泥與碎石，岸邊的白線改成斷續的水痕；高畫質夜晚的河面有月光碎影。
- 大樹露出樹根，樹幹底部沾著泥土（中、高畫質有立體的樹根）。
- 招牌、校車與皮卡近看更清晰，車身多了鈑金接縫、鉚釘與漆面顆粒（中、高畫質）。

### 1.19.2

- 效能改善：被房子擋住的東西不再送去畫，遠處看不出來的細小零件也略過，畫面看起來不變。
- 掉在地上與隊友手上的槍改用較輕的模型；低畫質連自己手上的槍一起減輕，約剩三分之一的面數。

### 1.19.1

- 樹林裡原本光禿的低窪地，重新長出蕨類與草叢。
- 修正遠看白色木板牆的波紋、清晨藤蔓泛白，以及樹木遠近切換時的網點。
- 路燈不再埋在樹葉裡過曝，夜晚站在燈下時手臂也不再過亮。
- 下游的浮標移到河中深水處。

### 1.19.0

- 新增五種怪物：殭屍居民（男、女）、殭屍犬、蒼白者、殭屍牛、殭屍鱷，各有自己的動作、叫聲與斷肢表現。
- 新增第二隻首領「裂爪」，每場與暴君隨機出現一隻。
- 暴君縮小頭部、重做腹肌，並保留手上的鎖鍊。
- 重做脹裂肚皮與吊帶工裝兩款噴吐者，肚子不再有酸液。

### 1.18.2

- 布幕、塑膠椅、腳踏車、鐵捲門等擺設改成陳舊的顏色，夜裡用手電筒照不再一片死白。
- 清除沒用到的程式碼。

### 1.18.1

- 修正光頭款感染者下巴過大，平時嘴巴不再大張。

### 1.18.0

- 住宅外牆重新出現腳踏車、花箱與小矮人（先前被誤判成沒有空間而沒擺出來）。
- 住宅與商店新增吊燈、雕花邊桌、蠟燭、石貓、塑膠椅等擺設。
- 學校、鎮公所、廣播站、倉庫避難所與船庫新增放映組、雕像、復古儀器、咖啡推車與航標浮筒。
- 街道新增人孔蓋、古典壁燈與塗鴉鐵捲門。

### 1.17.0

- 畫質改為低、中、高三種，在首頁下方直接選。
- 低畫質大幅減輕負擔：降低起始解析度、縮小貼圖、縮短家具與草木的顯示距離。
- 三種畫質都不再重複計算被擋住的景物，太遠的掉落槍枝也不再繪製。

### 1.16.2

- 修正按 Esc 關閉選單後又跳回選單。

### 1.16.1

- 電鋸的引擎聲調大，也傳得更遠。

### 1.16.0

- 持斧工人改名為伐木巨漢，新增電鋸與鋸木刀兩種外觀，各有自己的動作與聲音；血量與傷害相同，三種輪流出現。
- 展示區選伐木巨漢時可以切換三種武器，預設為長斧。

### 1.15.0

- 對戰的槍只放在屋內：11 處重點建築一定有長槍，手槍只在住宅且各兩把，一間最多一把；子彈與急救箱只在屋內或路上。
- 新增初級與高級護甲，受到攻擊時先扣護甲。
- 對戰縮圈時間加倍：3 分鐘後開始，15 分 30 秒縮完。
- 修正鋪地磚的屋子看不到物品光圈，以及部分物品陷進地板。

### 1.14.0

- 單人遊玩時，手槍與霰彈槍改由一般怪掉落，最多連續 10 隻必出一把；菁英怪只掉其他槍。
- 持斧工人數量加倍，血量 420 → 1080；裝甲巨漢血量 1040 → 2080（單人與多人都適用）。

### 1.13.0

- 學校、鎮公所、洗衣店、理髮店與修車廠開放進入，裡面都有補給。
- 修正商店、加油站與警局的牆頂在清晨漏光。

### 1.12.0

- 鎮公所廣場、墓園、水塔、貨運場與學校屋外新增陳設。

### 1.11.0

- 警局、加油站商店、五間倉庫與船庫各有專屬陳設；六頂軍營帳篷可以走進去。

### 1.10.0

- 教堂、穀倉、鋸木廠、四間獵屋與廣播站的室內重新布置。

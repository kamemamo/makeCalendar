#target illustrator
/*
 * makeCalendar.jsx — Adobe Illustrator 用カレンダー自動作成スクリプト
 *
 * ・ダイアログで年・月・用紙・デザインを選び、新規ドキュメントにカレンダーを描きます。
 * ・月めくり（1ヶ月 = 1アートボード）と年間カレンダー（1枚にまとめる）の 2 種類。
 * ・日本の祝日（振替休日・国民の休日を含む）を自動計算します（1980〜2099 年）。
 * ・色はグローバルスウォッチ、フォントは文字スタイルで作るので、後から一括変更できます。
 *
 * 使い方は README.md を見てください。
 * ExtendScript (ES3) で動かすため、let / const / アロー関数 / Array#forEach などは使っていません。
 */

var CAL = CAL || {};

(function (CAL) {

    CAL.VERSION = "1.2.0";
    CAL.MM = 72 / 25.4; // 1mm あたりのポイント数

    // ------------------------------------------------------------------
    // 小さな道具
    // ------------------------------------------------------------------
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    function trim(s) { return String(s).replace(/^\s+|\s+$/g, ""); }
    function dayKey(m, d) { return m + "/" + d; }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function copyObj(o) { var r = {}, k; for (k in o) { if (o.hasOwnProperty(k)) { r[k] = o[k]; } } return r; }
    CAL.trim = trim;
    CAL.pad2 = pad2;

    // ------------------------------------------------------------------
    // 日付の計算
    // ------------------------------------------------------------------
    function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }      // m は 1〜12
    function weekdayOf(y, m, d) { return new Date(y, m - 1, d).getDay(); }  // 0 = 日曜

    // y 年 m 月の第 n 週目の曜日 wd の日付
    function nthWeekday(y, m, n, wd) {
        var first = weekdayOf(y, m, 1);
        return 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
    }

    // 春分日・秋分日（1980〜2099 年で有効な近似式）
    function vernalEquinox(y) {
        if (y < 1980 || y > 2099) { return 21; }
        return Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    }
    function autumnalEquinox(y) {
        if (y < 1980 || y > 2099) { return 23; }
        return Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    }

    CAL.daysInMonth = daysInMonth;
    CAL.nthWeekday = nthWeekday;

    /**
     * y 年の日本の祝日・休日を返す。
     * 戻り値: { "月/日": "名前", ... }  例: { "1/1": "元日", "3/22": "振替休日" }
     */
    CAL.japaneseHolidays = function (y) {
        var h = {};
        function set(m, d, name) { h[dayKey(m, d)] = name; }

        if (y < 1949) { return h; }

        set(1, 1, "元日");
        if (y >= 2000) { set(1, nthWeekday(y, 1, 2, 1), "成人の日"); } else { set(1, 15, "成人の日"); }
        if (y >= 1967) { set(2, 11, "建国記念の日"); }
        if (y >= 2020) { set(2, 23, "天皇誕生日"); }
        set(3, vernalEquinox(y), "春分の日");
        if (y >= 2007) { set(4, 29, "昭和の日"); }
        else if (y >= 1989) { set(4, 29, "みどりの日"); }
        else { set(4, 29, "天皇誕生日"); }
        set(5, 3, "憲法記念日");
        if (y >= 2007) { set(5, 4, "みどりの日"); }
        set(5, 5, "こどもの日");

        if (y === 2020) { set(7, 23, "海の日"); }
        else if (y === 2021) { set(7, 22, "海の日"); }
        else if (y >= 2003) { set(7, nthWeekday(y, 7, 3, 1), "海の日"); }
        else if (y >= 1996) { set(7, 20, "海の日"); }

        if (y === 2020) { set(8, 10, "山の日"); }
        else if (y === 2021) { set(8, 8, "山の日"); }
        else if (y >= 2016) { set(8, 11, "山の日"); }

        if (y >= 2003) { set(9, nthWeekday(y, 9, 3, 1), "敬老の日"); }
        else if (y >= 1966) { set(9, 15, "敬老の日"); }
        set(9, autumnalEquinox(y), "秋分の日");

        if (y === 2020) { set(7, 24, "スポーツの日"); }
        else if (y === 2021) { set(7, 23, "スポーツの日"); }
        else if (y >= 2022) { set(10, nthWeekday(y, 10, 2, 1), "スポーツの日"); }
        else if (y >= 2000) { set(10, nthWeekday(y, 10, 2, 1), "体育の日"); }
        else if (y >= 1966) { set(10, 10, "体育の日"); }

        set(11, 3, "文化の日");
        set(11, 23, "勤労感謝の日");
        if (y >= 1989 && y <= 2018) { set(12, 23, "天皇誕生日"); }

        // 一度きりの祝日
        if (y === 1989) { set(2, 24, "昭和天皇の大喪の礼"); }
        if (y === 1990) { set(11, 12, "即位礼正殿の儀"); }
        if (y === 1993) { set(6, 9, "皇太子徳仁親王の結婚の儀"); }
        if (y === 2019) { set(5, 1, "天皇の即位の日"); set(10, 22, "即位礼正殿の儀"); }

        var base = copyObj(h);   // 「国民の祝日」そのもの
        var result = copyObj(h);
        var m, d, dim, t, k;

        // 振替休日: 祝日が日曜なら、その後の最も近い祝日でない日（2006 年までは翌日のみ）
        if (y >= 1973) {
            for (m = 1; m <= 12; m++) {
                dim = daysInMonth(y, m);
                for (d = 1; d <= dim; d++) {
                    if (!base.hasOwnProperty(dayKey(m, d)) || weekdayOf(y, m, d) !== 0) { continue; }
                    t = new Date(y, m - 1, d + 1);
                    if (y >= 2007) {
                        while (base.hasOwnProperty(dayKey(t.getMonth() + 1, t.getDate()))) {
                            t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
                        }
                    }
                    k = dayKey(t.getMonth() + 1, t.getDate());
                    if (t.getFullYear() === y && !result.hasOwnProperty(k)) { result[k] = "振替休日"; }
                }
            }
        }

        // 国民の休日: 前日と翌日が祝日に挟まれた平日（1985 年 12 月施行）
        if (y >= 1986) {
            for (m = 1; m <= 12; m++) {
                dim = daysInMonth(y, m);
                for (d = 1; d <= dim; d++) {
                    k = dayKey(m, d);
                    if (result.hasOwnProperty(k) || weekdayOf(y, m, d) === 0) { continue; }
                    var p = new Date(y, m - 1, d - 1), n = new Date(y, m - 1, d + 1);
                    if (p.getFullYear() === y && n.getFullYear() === y &&
                        base.hasOwnProperty(dayKey(p.getMonth() + 1, p.getDate())) &&
                        base.hasOwnProperty(dayKey(n.getMonth() + 1, n.getDate()))) {
                        result[k] = "国民の休日";
                    }
                }
            }
        }
        return result;
    };

    /**
     * 独自の休日のテキストを読む。1 行（またはカンマ区切り）に 1 件。
     *   12/29 年末休業      … 毎年
     *   2027/5/6 創立記念日 … その年だけ
     *   12/31               … 名前なし（色だけ変わる）
     * 戻り値: { every: {"12/29": "年末休業"}, dated: {"2027/5/6": "創立記念日"} }
     */
    CAL.parseCustomHolidays = function (text) {
        var out = { every: {}, dated: {} };
        var items = String(text || "").split(/[\r\n,、]+/);
        for (var i = 0; i < items.length; i++) {
            var line = trim(items[i]);
            if (line === "") { continue; }
            var mt = line.match(/^(?:(\d{4})[\/\-.])?(\d{1,2})[\/\-.](\d{1,2})\s*(.*)$/);
            if (!mt) { continue; }
            var mo = parseInt(mt[2], 10), da = parseInt(mt[3], 10);
            if (mo < 1 || mo > 12 || da < 1 || da > 31) { continue; }
            var name = trim(mt[4]);
            if (mt[1]) { out.dated[parseInt(mt[1], 10) + "/" + mo + "/" + da] = name; }
            else { out.every[dayKey(mo, da)] = name; }
        }
        return out;
    };

    /**
     * y 年 m 月のカレンダーの表を返す。
     * weekStart: 0 = 日曜始まり, 1 = 月曜始まり
     * sixRows:   true なら常に 6 週
     * 戻り値: [週][7] の配列。各要素は { y, m, d, wd, inMonth }
     */
    CAL.monthMatrix = function (y, m, weekStart, sixRows) {
        var offset = (weekdayOf(y, m, 1) - weekStart + 7) % 7;
        var dim = daysInMonth(y, m);
        var rows = sixRows ? 6 : Math.ceil((offset + dim) / 7);
        var weeks = [];
        for (var r = 0; r < rows; r++) {
            var week = [];
            for (var c = 0; c < 7; c++) {
                var n = r * 7 + c - offset + 1;
                var t = new Date(y, m - 1, n);
                week.push({ y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), wd: t.getDay(), inMonth: n >= 1 && n <= dim });
            }
            weeks.push(week);
        }
        return weeks;
    };

    // 開始年月から count ヶ月分の [{y, m}] を返す
    CAL.monthList = function (year, startMonth, count) {
        var list = [];
        for (var i = 0; i < count; i++) {
            var mm = startMonth - 1 + i;
            list.push({ y: year + Math.floor(mm / 12), m: (mm % 12) + 1 });
        }
        return list;
    };

    CAL.WEEK_LABELS = [
        ["日", "月", "火", "水", "木", "金", "土"],
        ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"],
        ["S", "M", "T", "W", "T", "F", "S"]
    ];
    CAL.MONTHS_EN = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];

    // 用紙: [表示名, 幅mm, 高さmm]
    CAL.PAPERS = [
        ["A4 縦", 210, 297], ["A4 横", 297, 210],
        ["A3 縦", 297, 420], ["A3 横", 420, 297],
        ["B5 縦", 182, 257], ["B5 横", 257, 182],
        ["B4 縦", 257, 364], ["B4 横", 364, 257],
        ["はがき 縦", 100, 148], ["はがき 横", 148, 100],
        ["卓上 横 (180×130)", 180, 130],
        ["Letter 縦", 215.9, 279.4], ["Letter 横", 279.4, 215.9],
        ["カスタム", 0, 0]
    ];

    // ------------------------------------------------------------------
    // 設定
    // ------------------------------------------------------------------
    CAL.defaults = function () {
        var now = new Date();
        return {
            year: now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear(), // 10 月以降は来年
            startMonth: 1,
            count: 12,
            paper: 0,          // CAL.PAPERS の番号
            width: 210,        // mm
            height: 297,       // mm
            yearly: false,     // true: 1 枚にまとめる（年間カレンダー）
            columns: 3,        // 年間カレンダーの列数
            weekStart: 0,      // 0: 日曜始まり 1: 月曜始まり
            weekLabel: 0,      // CAL.WEEK_LABELS の番号
            titleStyle: 0,     // 0: 「1 JANUARY 2027」 1: 「2027年 1月」 2: 「January 2027」
            datePos: 0,        // 0: 中央 1: 左上
            dateSize: 0,       // 日付の大きさ 0: 大 1: 中 2: 小
            memo: 0,           // マスの中のメモ罫線 0: なし 1: 点線 2: 薄い実線 3: 実線
            memoCount: 0,      // メモ罫線の本数 0: 自動 1〜6: その本数
            lines: 1,          // 0: 格子 1: 横線のみ 2: なし
            sixRows: false,    // 常に 6 週分の行を作る
            showAdjacent: true,// 前後の月の日付を薄く表示
            rgb: false,        // false: CMYK true: RGB
            holidays: true,    // 日本の祝日
            holidayNames: true,
            redSunday: true,
            blueSaturday: true,
            custom: "",
            font: "HiraginoSans-W3",
            titleFont: "HiraginoSans-W6"
        };
    };

    CAL.mergeSettings = function (base, extra) {
        var s = copyObj(base), k;
        if (extra) { for (k in extra) { if (extra.hasOwnProperty(k) && s.hasOwnProperty(k)) { s[k] = extra[k]; } } }
        return s;
    };

    function settingsFile() { return new File(Folder.userData + "/makeCalendar_settings.txt"); }

    CAL.loadSettings = function () {
        var s = CAL.defaults();
        try {
            var f = settingsFile();
            if (f.exists) {
                f.encoding = "UTF-8";
                f.open("r");
                var saved = eval(f.read());
                f.close();
                delete saved.year; // 年は毎回「今年／来年」から始める
                s = CAL.mergeSettings(s, saved);
            }
        } catch (e) { /* 読めなければ初期値 */ }
        return s;
    };

    CAL.saveSettings = function (s) {
        try {
            var f = settingsFile();
            f.encoding = "UTF-8";
            f.open("w");
            f.write(s.toSource());
            f.close();
        } catch (e) { /* 保存できなくても続行 */ }
    };

    // ------------------------------------------------------------------
    // ダイアログ
    // ------------------------------------------------------------------
    function numberedItems(from, to, suffix) {
        var a = [];
        for (var i = from; i <= to; i++) { a.push(i + suffix); }
        return a;
    }

    // フォント検索ダイアログ。選ばれたフォントの PostScript 名を返す（キャンセル時は null）
    var fontCache = null;
    function pickFont(current) {
        if (!fontCache) {
            fontCache = [];
            var tfs = app.textFonts;
            for (var i = 0; i < tfs.length; i++) {
                var f = tfs[i];
                fontCache.push({ name: f.name, label: f.family + " " + f.style + "    (" + f.name + ")" });
            }
        }
        var w = new Window("dialog", "フォントを選ぶ");
        w.alignChildren = "fill";
        var g = w.add("group");
        g.add("statictext", undefined, "キーワード:");
        var kw = g.add("edittext", undefined, "");
        kw.characters = 24;
        var btn = g.add("button", undefined, "検索");
        var list = w.add("listbox", undefined, []);
        list.preferredSize = [460, 320];
        w.add("statictext", undefined, "ファミリー名・PostScript 名の一部で探します（例: Hiragino, ヒラギノ, Gothic, Mincho）");
        var bg = w.add("group");
        bg.alignment = "right";
        bg.add("button", undefined, "キャンセル", { name: "cancel" });
        var ok = bg.add("button", undefined, "OK");

        function fill() {
            list.removeAll();
            var q = trim(kw.text).toLowerCase(), n = 0;
            for (var i = 0; i < fontCache.length; i++) {
                var fc = fontCache[i];
                if (q === "" || fc.label.toLowerCase().indexOf(q) >= 0) {
                    var it = list.add("item", fc.label);
                    it.fontName = fc.name;
                    if (fc.name === current) { list.selection = it; }
                    if (++n >= 800) { break; }
                }
            }
        }
        btn.onClick = fill;
        kw.onChange = fill;
        list.onDoubleClick = function () { if (list.selection) { w.close(1); } };
        ok.onClick = function () {
            if (!list.selection) { alert("フォントを選んでください。"); return; }
            w.close(1);
        };
        fill();
        if (w.show() === 1 && list.selection) { return list.selection.fontName; }
        return null;
    }

    function addDropdown(parent, label, items, index) {
        var g = parent.add("group");
        var st = g.add("statictext", undefined, label);
        st.preferredSize.width = 96;
        var dd = g.add("dropdownlist", undefined, items);
        dd.selection = clamp(index, 0, items.length - 1);
        return dd;
    }

    CAL.showDialog = function (s) {
        var w = new Window("dialog", "カレンダー作成 v" + CAL.VERSION);
        w.orientation = "column";
        w.alignChildren = "fill";

        // --- 期間 ---
        var p1 = w.add("panel", undefined, "期間");
        p1.orientation = "row";
        p1.alignChildren = "center";
        p1.margins = [12, 16, 12, 10];
        p1.add("statictext", undefined, "年:");
        var eYear = p1.add("edittext", undefined, String(s.year));
        eYear.characters = 6;
        p1.add("statictext", undefined, "開始月:");
        var dStart = p1.add("dropdownlist", undefined, numberedItems(1, 12, "月"));
        dStart.selection = clamp(s.startMonth - 1, 0, 11);
        p1.add("statictext", undefined, "期間:");
        var dCount = p1.add("dropdownlist", undefined, numberedItems(1, 24, "ヶ月"));
        dCount.selection = clamp(s.count - 1, 0, 23);

        // --- 用紙とレイアウト ---
        var p2 = w.add("panel", undefined, "用紙とレイアウト");
        p2.alignChildren = "left";
        p2.margins = [12, 16, 12, 10];
        var g21 = p2.add("group");
        g21.add("statictext", undefined, "用紙:");
        var paperNames = [];
        for (var i = 0; i < CAL.PAPERS.length; i++) { paperNames.push(CAL.PAPERS[i][0]); }
        var dPaper = g21.add("dropdownlist", undefined, paperNames);
        dPaper.selection = clamp(s.paper, 0, CAL.PAPERS.length - 1);
        g21.add("statictext", undefined, "幅:");
        var eW = g21.add("edittext", undefined, String(s.width));
        eW.characters = 6;
        g21.add("statictext", undefined, "mm   高さ:");
        var eH = g21.add("edittext", undefined, String(s.height));
        eH.characters = 6;
        g21.add("statictext", undefined, "mm");

        var syncing = false;
        dPaper.onChange = function () {
            var p = CAL.PAPERS[dPaper.selection.index];
            if (p[1] > 0) { syncing = true; eW.text = String(p[1]); eH.text = String(p[2]); syncing = false; }
        };
        eW.onChanging = eH.onChanging = function () {
            if (syncing) { return; }
            dPaper.selection = CAL.PAPERS.length - 1; // カスタム
        };

        var g22 = p2.add("group");
        g22.orientation = "column";
        g22.alignChildren = "left";
        var rbMonthly = g22.add("radiobutton", undefined, "1ヶ月 = 1アートボード（月めくり）");
        var g23 = g22.add("group");
        var rbYearly = g23.add("radiobutton", undefined, "全部の月を 1 枚にまとめる（年間カレンダー）  列数:");
        var dCols = g23.add("dropdownlist", undefined, ["1", "2", "3", "4", "6"]);
        var colValues = [1, 2, 3, 4, 6];
        dCols.selection = 2;
        for (i = 0; i < colValues.length; i++) { if (colValues[i] === s.columns) { dCols.selection = i; } }
        // 2 つのラジオボタンが別グループにあるので、排他は自前で行う
        rbMonthly.value = !s.yearly;
        rbYearly.value = !!s.yearly;
        dCols.enabled = !!s.yearly;
        rbMonthly.onClick = function () { rbYearly.value = false; dCols.enabled = false; };
        rbYearly.onClick = function () { rbMonthly.value = false; dCols.enabled = true; };

        // --- デザイン ---
        var p3 = w.add("panel", undefined, "デザイン");
        p3.orientation = "row";
        p3.alignChildren = "top";
        p3.margins = [12, 16, 12, 10];
        var c1 = p3.add("group");
        c1.orientation = "column";
        c1.alignChildren = "left";
        var c2 = p3.add("group");
        c2.orientation = "column";
        c2.alignChildren = "left";
        var dWeekStart = addDropdown(c1, "週の始まり:", ["日曜日", "月曜日"], s.weekStart);
        var dWeekLabel = addDropdown(c1, "曜日の表記:", ["日 月 火 …", "SUN MON TUE …", "S M T …"], s.weekLabel);
        var dTitle = addDropdown(c1, "見出し:", ["1  JANUARY 2027", "2027年 1月", "January 2027"], s.titleStyle);
        var dDateSize = addDropdown(c1, "日付の大きさ:", ["大", "中", "小"], s.dateSize);
        var dColor = addDropdown(c1, "カラーモード:", ["CMYK（印刷用）", "RGB（画面用）"], s.rgb ? 1 : 0);
        var dDatePos = addDropdown(c2, "日付の位置:", ["マスの中央", "マスの左上"], s.datePos);
        var dLines = addDropdown(c2, "罫線:", ["格子", "横線のみ", "なし"], s.lines);
        var dMemo = addDropdown(c2, "メモ罫線:", ["なし", "点線", "薄い実線", "実線"], s.memo);
        var dMemoCount = addDropdown(c2, "メモの行数:", ["自動", "1", "2", "3", "4", "5", "6"], s.memoCount);
        dMemoCount.enabled = s.memo !== 0;
        dMemo.onChange = function () { dMemoCount.enabled = dMemo.selection.index !== 0; };
        var cbSix = c1.add("checkbox", undefined, "常に 6 週分の行を作る");
        cbSix.value = !!s.sixRows;
        var cbAdj = c2.add("checkbox", undefined, "前後の月の日付を薄く表示");
        cbAdj.value = !!s.showAdjacent;

        // --- 祝日と色 ---
        var p4 = w.add("panel", undefined, "祝日と色");
        p4.alignChildren = "left";
        p4.margins = [12, 16, 12, 10];
        var g41 = p4.add("group");
        var cbHol = g41.add("checkbox", undefined, "日本の祝日");
        cbHol.value = !!s.holidays;
        var cbHolName = g41.add("checkbox", undefined, "祝日名を表示");
        cbHolName.value = !!s.holidayNames;
        var cbRed = g41.add("checkbox", undefined, "日曜・祝日を赤");
        cbRed.value = !!s.redSunday;
        var cbBlue = g41.add("checkbox", undefined, "土曜を青");
        cbBlue.value = !!s.blueSaturday;
        p4.add("statictext", undefined, "独自の休日（1 行に 1 件。例: 12/29 年末休業　2027/5/6 創立記念日）");
        var eCustom = p4.add("edittext", undefined, s.custom, { multiline: true, scrolling: true });
        eCustom.preferredSize = [480, 64];

        // --- フォント ---
        var p5 = w.add("panel", undefined, "フォント（PostScript 名）");
        p5.alignChildren = "left";
        p5.margins = [12, 16, 12, 10];
        function fontRow(label, value) {
            var g = p5.add("group");
            var st = g.add("statictext", undefined, label);
            st.preferredSize.width = 60;
            var e = g.add("edittext", undefined, value);
            e.characters = 28;
            var b = g.add("button", undefined, "検索…");
            b.onClick = function () {
                var name = pickFont(trim(e.text));
                if (name) { e.text = name; }
            };
            return e;
        }
        var eFont = fontRow("本文:", s.font);
        var eTitleFont = fontRow("見出し:", s.titleFont);

        // --- ボタン ---
        var gb = w.add("group");
        gb.alignment = "right";
        gb.add("button", undefined, "キャンセル", { name: "cancel" });
        var bOk = gb.add("button", undefined, "作成", { name: "ok" });

        var result = null;
        bOk.onClick = function () {
            var y = parseInt(eYear.text, 10);
            var wmm = parseFloat(eW.text), hmm = parseFloat(eH.text);
            if (isNaN(y) || y < 1980 || y > 2099) { alert("年は 1980〜2099 の数字で入力してください。"); return; }
            if (isNaN(wmm) || isNaN(hmm) || wmm < 30 || hmm < 30 || wmm > 5000 || hmm > 5000) {
                alert("用紙の幅・高さは 30〜5000 mm で入力してください。");
                return;
            }
            result = CAL.mergeSettings(s, {
                year: y,
                startMonth: dStart.selection.index + 1,
                count: dCount.selection.index + 1,
                paper: dPaper.selection.index,
                width: wmm,
                height: hmm,
                yearly: rbYearly.value,
                columns: colValues[dCols.selection.index],
                weekStart: dWeekStart.selection.index,
                weekLabel: dWeekLabel.selection.index,
                titleStyle: dTitle.selection.index,
                datePos: dDatePos.selection.index,
                dateSize: dDateSize.selection.index,
                memo: dMemo.selection.index,
                memoCount: dMemoCount.selection.index,
                lines: dLines.selection.index,
                sixRows: cbSix.value,
                showAdjacent: cbAdj.value,
                rgb: dColor.selection.index === 1,
                holidays: cbHol.value,
                holidayNames: cbHolName.value,
                redSunday: cbRed.value,
                blueSaturday: cbBlue.value,
                custom: eCustom.text,
                font: trim(eFont.text),
                titleFont: trim(eTitleFont.text)
            });
            w.close(1);
        };

        if (w.show() !== 1) { return null; }
        return result;
    };

    // ------------------------------------------------------------------
    // 描画
    // ------------------------------------------------------------------
    var FALLBACK_FONTS = ["HiraginoSans-W3", "HiraKakuProN-W3", "KozGoPr6N-Regular", "SourceHanSans-Regular", "MyriadPro-Regular", "ArialMT"];

    function findFont(name) {
        var tryList = [name].concat(FALLBACK_FONTS);
        for (var i = 0; i < tryList.length; i++) {
            if (!tryList[i]) { continue; }
            try { return app.textFonts.getByName(tryList[i]); } catch (e) { /* 次の候補へ */ }
        }
        return null;
    }

    function processColor(doc, spec) {
        var c;
        if (doc.documentColorSpace === DocumentColorSpace.RGB) {
            c = new RGBColor();
            c.red = spec.r; c.green = spec.g; c.blue = spec.b;
        } else {
            c = new CMYKColor();
            c.cyan = spec.c; c.magenta = spec.m; c.yellow = spec.y; c.black = spec.k;
        }
        return c;
    }

    // グローバルプロセスカラーのスウォッチを作り、それを参照する色を返す
    // （まれに Illustrator 内部エラーでスウォッチを作れないことがあるので、その時は普通の色で続行する）
    function globalSwatch(doc, group, name, spec) {
        var color = processColor(doc, spec);
        try {
            var sp;
            try { sp = doc.spots.getByName(name); } catch (e) {
                sp = doc.spots.add();
                try { sp.name = name; } catch (e1) { /* 名前を付けられなくても色としては使える */ }
            }
            sp.colorType = ColorModel.PROCESS;
            sp.color = color;
            if (group) { try { group.addSpot(sp); } catch (e2) { /* グループ化できなくても続行 */ } }
            var sc = new SpotColor();
            sc.spot = sp;
            sc.tint = 100;
            return sc;
        } catch (e3) {
            return color;
        }
    }

    // スウォッチの色を指定の濃さ（%）にした色を返す（スウォッチを作れなかった時はそのまま）
    function tintOf(color, percent) {
        if (color.typename !== "SpotColor") { return color; }
        var t = new SpotColor();
        t.spot = color.spot;
        t.tint = percent;
        return t;
    }

    function charStyle(doc, name, font) {
        var cs;
        try { cs = doc.characterStyles.getByName(name); } catch (e) { cs = doc.characterStyles.add(name); }
        if (font) { cs.characterAttributes.textFont = font; }
        return cs;
    }

    function makeContext(doc, s) {
        var ctx = { s: s, holidayCache: {}, custom: CAL.parseCustomHolidays(s.custom) };
        var group = null;
        try { group = doc.swatchGroups.add(); group.name = "カレンダー"; } catch (e) { group = null; }
        ctx.colors = {
            text: globalSwatch(doc, group, "カレンダー 文字", { c: 0, m: 0, y: 0, k: 90, r: 40, g: 40, b: 40 }),
            sun: globalSwatch(doc, group, "カレンダー 日曜・祝日", { c: 0, m: 85, y: 70, k: 0, r: 220, g: 60, b: 60 }),
            sat: globalSwatch(doc, group, "カレンダー 土曜", { c: 80, m: 40, y: 0, k: 0, r: 40, g: 110, b: 190 }),
            muted: globalSwatch(doc, group, "カレンダー 前後の月", { c: 0, m: 0, y: 0, k: 30, r: 190, g: 190, b: 190 }),
            line: globalSwatch(doc, group, "カレンダー 罫線", { c: 0, m: 0, y: 0, k: 35, r: 180, g: 180, b: 180 }),
            memo: globalSwatch(doc, group, "カレンダー メモ罫線", { c: 0, m: 0, y: 0, k: 40, r: 165, g: 165, b: 165 })
        };
        var bodyFont = findFont(s.font);
        var titleFont = findFont(s.titleFont) || bodyFont;
        ctx.styles = {
            title: charStyle(doc, "カレンダー 見出し", titleFont),
            week: charStyle(doc, "カレンダー 曜日", bodyFont),
            date: charStyle(doc, "カレンダー 日付", titleFont),
            note: charStyle(doc, "カレンダー 祝日名", bodyFont)
        };

        // 祝日名を返す。祝日でなければ null（名前のない独自の休日は ""）
        ctx.holidayOf = function (y, m, d) {
            var k = dayKey(m, d);
            if (s.holidays) {
                if (!ctx.holidayCache[y]) { ctx.holidayCache[y] = CAL.japaneseHolidays(y); }
                if (ctx.holidayCache[y].hasOwnProperty(k)) { return ctx.holidayCache[y][k]; }
            }
            var full = y + "/" + k;
            if (ctx.custom.dated.hasOwnProperty(full)) { return ctx.custom.dated[full]; }
            if (ctx.custom.every.hasOwnProperty(k)) { return ctx.custom.every[k]; }
            return null;
        };

        ctx.colorFor = function (wd, isHoliday, inMonth) {
            if (!inMonth) { return ctx.colors.muted; }
            if (s.redSunday && (isHoliday || wd === 0)) { return ctx.colors.sun; }
            if (s.blueSaturday && wd === 6) { return ctx.colors.sat; }
            return ctx.colors.text;
        };
        return ctx;
    }

    function addText(parent, str, x, y, size, style, color, just) {
        var tf = parent.textFrames.pointText([x, y]);
        tf.contents = str;
        var tr = tf.textRange;
        if (style) { try { style.applyTo(tr, true); } catch (e) { /* スタイルが使えなければそのまま */ } }
        tr.characterAttributes.size = size;
        tr.characterAttributes.fillColor = color;
        tr.paragraphAttributes.justification = just;
        return tf;
    }

    function addLine(parent, x1, y1, x2, y2, width, color) {
        var p = parent.pathItems.add();
        p.setEntirePath([[x1, y1], [x2, y2]]);
        p.filled = false;
        p.stroked = true;
        p.strokeWidth = width;
        p.strokeColor = color;
        return p;
    }

    function subGroup(parent, name) {
        var g = parent.groupItems.add();
        g.name = name;
        return g;
    }

    // 見出し（月名）を描く。r は月全体の枠、h は見出しの高さ
    function drawTitle(parent, r, h, y, m, ctx) {
        var g = subGroup(parent, "見出し");
        var st = ctx.styles.title, col = ctx.colors.text, s = ctx.s;
        var LEFT = Justification.LEFT;
        if (s.titleStyle === 0) {
            // 大きな月の数字 + 英語の月名と年
            var big = h * 0.82, base = r.t - h * 0.8, sub = h * 0.2;
            var tf = addText(g, String(m), r.l, base, big, st, col, LEFT);
            var x2 = tf.left + tf.width + h * 0.14;
            addText(g, CAL.MONTHS_EN[m - 1].toUpperCase(), x2, base + sub * 1.35, sub, st, col, LEFT);
            addText(g, String(y), x2, base, sub, st, col, LEFT);
        } else if (s.titleStyle === 1) {
            // 2027年 1月（中央）
            var b1 = h * 0.62, s1 = b1 * 0.45, base1 = r.t - h * 0.74;
            var t1 = addText(g, y + "年", r.l, base1, s1, st, col, LEFT);
            var t2 = addText(g, m + "月", r.l, base1, b1, st, col, LEFT);
            var gap = s1 * 0.5;
            var x0 = r.l + (r.w - (t1.width + gap + t2.width)) / 2;
            t1.left = x0;
            t2.left = x0 + t1.width + gap;
        } else {
            // January 2027（中央）
            addText(g, CAL.MONTHS_EN[m - 1] + " " + y, r.l + r.w / 2, r.t - h * 0.72, h * 0.5, st, col, Justification.CENTER);
        }
    }

    /**
     * 1 ヶ月分を描く。
     * r: { l, t, w, h }（ポイント。t は上端で、下に行くほど値が小さくなる）
     */
    function drawMonth(parent, r, y, m, ctx, sixRows) {
        var s = ctx.s;
        var grp = subGroup(parent, y + "-" + pad2(m));
        var weeks = CAL.monthMatrix(y, m, s.weekStart, sixRows || s.sixRows);
        var rows = weeks.length;
        var titleH = r.h * 0.17, headerH = r.h * 0.075;
        var cellW = r.w / 7;
        var gridTop = r.t - titleH - headerH;
        var cellH = (r.h - titleH - headerH) / rows;
        var base = Math.min(cellW, cellH);
        var center = s.datePos === 0;
        var dszFull = base * (center ? 0.38 : 0.3);                // 日付の文字サイズ（「大」のとき）
        var dsz = dszFull * ([1, 0.72, 0.52][s.dateSize] || 1);    // 実際の日付の文字サイズ
        var i, c;

        drawTitle(grp, r, titleH, y, m, ctx);

        // 罫線（文字より下に置くため先に描く）
        if (s.lines !== 2) {
            var gl = subGroup(grp, "罫線");
            var lw = clamp(base * 0.012, 0.25, 0.6);
            for (i = 0; i <= rows; i++) {
                addLine(gl, r.l, gridTop - cellH * i, r.l + r.w, gridTop - cellH * i, lw, ctx.colors.line);
            }
            if (s.lines === 0) {
                for (i = 0; i <= 7; i++) {
                    addLine(gl, r.l + cellW * i, gridTop, r.l + cellW * i, gridTop - cellH * rows, lw, ctx.colors.line);
                }
            }
        }

        // 曜日
        var gw = subGroup(grp, "曜日");
        var labels = CAL.WEEK_LABELS[s.weekLabel] || CAL.WEEK_LABELS[0];
        var wsz = Math.min(headerH * 0.7, cellW * (s.weekLabel === 1 ? 0.24 : 0.34), dszFull * 0.85);
        var wy = r.t - titleH - headerH / 2 - wsz * 0.35;
        for (c = 0; c < 7; c++) {
            var wd = (s.weekStart + c) % 7;
            addText(gw, labels[wd], r.l + cellW * (c + 0.5), wy, wsz, ctx.styles.week, ctx.colorFor(wd, false, true), Justification.CENTER);
        }

        // 日付
        var pad = base * 0.1;
        var memoOn = s.memo !== 0;
        var noteMax = Math.min(dszFull * (center ? 0.4 : 0.45), dsz * 0.8);
        var namesOn = s.holidayNames && noteMax >= 4; // 小さすぎて読めない時は祝日名を出さない
        var numDrop = pad + dsz * 0.72;                // マス上端から日付のベースラインまで（メモ罫線ありのとき）

        // メモ罫線の位置（どのマスも同じ高さに揃える）
        var memoTop = 0, memoStep = 0, memoN = 0, memoW = 0;
        if (memoOn) {
            memoTop = numDrop + pad * 0.9;
            if (center && namesOn) { memoTop += noteMax * 1.3; } // 日付の下に祝日名を入れる分
            var memoH = cellH - memoTop;
            memoN = s.memoCount > 0 ? s.memoCount : Math.floor(memoH / (6.5 * CAL.MM) - 0.4); // 自動は約 6.5mm 間隔
            memoStep = memoN >= 1 ? memoH / (memoN + 0.4) : 0;
            if (memoStep < 2 * CAL.MM) { memoN = 0; }   // 狭すぎて書けないときは引かない
            if (s.memo === 1) { memoW = clamp(base * 0.012, 0.5, 0.9); }        // 点線
            else if (s.memo === 2) { memoW = clamp(base * 0.004, 0.25, 0.3); }  // 薄い実線
            else { memoW = clamp(base * 0.006, 0.25, 0.4); }                    // 実線
        }
        // 薄い実線はメモ罫線スウォッチの 50% の濃さにする（スウォッチを変えれば一緒に変わる）
        var memoColor = s.memo === 2 ? tintOf(ctx.colors.memo, 50) : ctx.colors.memo;
        var gm = memoN ? subGroup(grp, "メモ罫線") : null;
        var gd = subGroup(grp, "日付");
        var gn = namesOn ? subGroup(grp, "祝日名") : null;

        for (i = 0; i < rows; i++) {
            for (c = 0; c < 7; c++) {
                var cell = weeks[i][c];
                if (!cell.inMonth && !s.showAdjacent) { continue; }
                var cl = r.l + cellW * c, ct = gridTop - cellH * i;
                var hol = cell.inMonth ? ctx.holidayOf(cell.y, cell.m, cell.d) : null;
                var col = ctx.colorFor(cell.wd, hol !== null, cell.inMonth);

                if (gm && cell.inMonth) {
                    for (var k = 1; k <= memoN; k++) {
                        var ly = ct - memoTop - memoStep * k;
                        var ml = addLine(gm, cl + pad, ly, cl + cellW - pad, ly, memoW, memoColor);
                        if (s.memo === 1) {
                            ml.strokeCap = StrokeCap.ROUNDENDCAP;
                            ml.strokeDashes = [0, memoW * 3.5]; // 長さ 0 の線 + 丸い端 = 点
                        }
                    }
                }

                var numTf;
                if (center && !memoOn) {
                    var cy = ct - cellH * (namesOn ? 0.44 : 0.5);
                    numTf = addText(gd, String(cell.d), cl + cellW / 2, cy - dsz * 0.35, dsz, ctx.styles.date, col, Justification.CENTER);
                } else if (center) {
                    numTf = addText(gd, String(cell.d), cl + cellW / 2, ct - numDrop, dsz, ctx.styles.date, col, Justification.CENTER);
                } else {
                    numTf = addText(gd, String(cell.d), cl + pad, ct - numDrop, dsz, ctx.styles.date, col, Justification.LEFT);
                }

                if (namesOn && hol) {
                    var nsz;
                    if (!memoOn) {
                        nsz = Math.min(noteMax, (cellW - pad * 2) / hol.length);
                        if (nsz >= 3.5) {
                            if (center) {
                                addText(gn, hol, cl + cellW / 2, ct - cellH + cellH * 0.12, nsz, ctx.styles.note, col, Justification.CENTER);
                            } else {
                                addText(gn, hol, cl + pad, ct - cellH + pad, nsz, ctx.styles.note, col, Justification.LEFT);
                            }
                        }
                    } else if (center) {
                        // 日付のすぐ下
                        nsz = Math.min(noteMax, (cellW - pad * 2) / hol.length);
                        if (nsz >= 3.5) {
                            addText(gn, hol, cl + cellW / 2, ct - numDrop - noteMax * 1.15, nsz, ctx.styles.note, col, Justification.CENTER);
                        }
                    } else {
                        // 日付の右側（右寄せ）
                        nsz = Math.min(noteMax, (cellW - pad * 3 - numTf.width) / hol.length);
                        if (nsz >= 3.5) {
                            addText(gn, hol, cl + cellW - pad, ct - numDrop, nsz, ctx.styles.note, col, Justification.RIGHT);
                        }
                    }
                }
            }
        }
        return grp;
    }

    // ------------------------------------------------------------------
    // 実行
    // ------------------------------------------------------------------
    CAL.run = function (s) {
        var MM = CAL.MM;
        var months = CAL.monthList(s.year, s.startMonth, s.count);
        var space = s.rgb ? DocumentColorSpace.RGB : DocumentColorSpace.CMYK;
        var W = s.width * MM, H = s.height * MM;
        var doc, layer, i, rect, l, t, w, h, mg;

        if (!s.yearly) {
            doc = app.documents.add(space, W, H, months.length, DocumentArtboardLayout.GridByRow, 20 * MM, Math.min(4, months.length));
        } else {
            doc = app.documents.add(space, W, H);
        }
        layer = doc.layers[0];
        layer.name = "カレンダー";
        var ctx = makeContext(doc, s);

        if (!s.yearly) {
            // 月めくり: 1 ヶ月 = 1 アートボード
            for (i = 0; i < months.length; i++) {
                var ab = doc.artboards[i];
                ab.name = months[i].y + "-" + pad2(months[i].m);
                rect = ab.artboardRect; // [左, 上, 右, 下]
                l = rect[0]; t = rect[1]; w = rect[2] - rect[0]; h = rect[1] - rect[3];
                mg = Math.min(w, h) * 0.07;
                drawMonth(layer, { l: l + mg, t: t - mg, w: w - mg * 2, h: h - mg * 2 }, months[i].y, months[i].m, ctx, false);
            }
        } else {
            // 年間カレンダー: 1 枚に全部の月
            rect = doc.artboards[0].artboardRect;
            l = rect[0]; t = rect[1]; w = rect[2] - rect[0]; h = rect[1] - rect[3];
            mg = Math.min(w, h) * 0.06;
            var iw = w - mg * 2, ih = h - mg * 2;
            var headH = ih * 0.09;
            var first = months[0], last = months[months.length - 1];
            var sheetTitle = (first.m === 1 && months.length === 12) ? String(first.y)
                : first.y + "." + first.m + " – " + last.y + "." + last.m;
            addText(layer, sheetTitle, l + w / 2, t - mg - headH * 0.72, headH * 0.6, ctx.styles.title, ctx.colors.text, Justification.CENTER);

            var cols = Math.min(s.columns, months.length);
            var rowsN = Math.ceil(months.length / cols);
            var gx = iw * 0.05, gy = ih * 0.025;
            var mw = (iw - gx * (cols - 1)) / cols;
            var mh = (ih - headH - gy * (rowsN - 1)) / rowsN;
            for (i = 0; i < months.length; i++) {
                var col = i % cols, row = Math.floor(i / cols);
                drawMonth(layer, {
                    l: l + mg + (mw + gx) * col,
                    t: t - mg - headH - (mh + gy) * row,
                    w: mw,
                    h: mh
                }, months[i].y, months[i].m, ctx, true);
            }
        }

        doc.selection = null;
        try { app.executeMenuCommand("fitall"); } catch (e) { /* 表示合わせに失敗しても問題なし */ }
        return doc;
    };

    CAL.main = function () {
        var testSettings = $.global.MAKE_CALENDAR_SETTINGS; // 自動テスト用（ダイアログを出さない）
        if (testSettings) {
            return CAL.run(CAL.mergeSettings(CAL.defaults(), testSettings));
        }
        var s = CAL.showDialog(CAL.loadSettings());
        if (!s) { return null; }
        CAL.saveSettings(s);
        try {
            return CAL.run(s);
        } catch (e) {
            alert("カレンダーの作成中にエラーが起きました。\n" + e + (e.line ? "\n（" + e.line + " 行目）" : ""));
        }
        return null;
    };

}(CAL));

// Illustrator で実行されたときだけ動かす（Node.js などで読み込んだときは計算関数だけ使える）
if (typeof BridgeTalk !== "undefined" && BridgeTalk.appName === "illustrator") {
    CAL.main();
}

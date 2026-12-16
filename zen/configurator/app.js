// ZEN Configurator — v2 UI.
//
// One page, four tabs, rendered by re-running render() into #app after every
// state change. There is no build step and no framework: the app is a pure
// function of `state` plus a delegated event handler, which is enough at this
// size and keeps the file readable next to the design it was ported from.
//
// The wire protocol (protocol.js) is untouched; everything the keyboard can
// actually do today goes through ZenConfigClient. Features the firmware does
// not have yet are gated behind FEATURES below so the UI can ship now and be
// switched on per feature as the firmware catches up.

"use strict";

// --- What this firmware can actually do ------------------------------------
//
// Nearly everything is capability-detected at runtime now: the keyboard either
// answers the command or it does not, which is more honest than a flag someone
// has to remember to flip when the firmware changes.
//
//   trackball angle   angleSupported()      (pointer settings version)
//   auto-mouse        autoMouseSupported()  (does GET_AUTO_MOUSE answer?)
//   Bluetooth         state.bleProfiles     (does GET_BLE_PROFILES answer?)
//   combos            state.comboRuntime    (does GET_COMBO_META answer?)
//                        Firmware without editable slots has its combos
//                        compiled in from keymap.keymap, so the tab falls back
//                        to editing that file; canWriteKeymapInPlace() only
//                        picks how the file is read and written.
//   macros            state.macroRuntime    (does GET_MACRO_META answer?)
//                        No file fallback -- older firmware cannot play one.
const FEATURES = {
  // Deliberately not offered for the trackball: the ball already coasts on its
  // own, so software inertia would stack on top of real sensor motion. It is a
  // trackpad feature, and the trackpad build's CONFIG_IQS7211E_SCROLLER_INERTIA
  // is not wired to the settings yet.
  inertia: false,
};

// --- Local storage ----------------------------------------------------------

const LS = {
  theme: "zen-configurator-theme",
  layerNames: "zen-configurator-layer-names",
  profiles: "zen-configurator-profiles",
  keymapPath: "zen-configurator-keymap-path",
  look: "zen-configurator-look",
  recents: "zen-configurator-recent-colours",
  keyboard: "zen-configurator-keyboard",
};

function lsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (_error) {
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_error) {
    /* private window / quota — the app still works, it just forgets */
  }
}

// --- The keyboards this app knows ------------------------------------------
//
// Two boards speak the same ZEN1 protocol and are edited here: the split ZEN
// and the unibody ZEN Uni. Everything that differs between them lives in this
// table, and the rest of the app reads it through KB -- whichever one is being
// drawn at the moment.
//
// Which one that is comes from the keyboard itself. GET_KEYMAP_META reports
// how many key positions it has, and the two counts differ (50 and 46), so
// keyboardForCount() reads it off that. Nothing is taken from the keyboard's
// name: the owner can change it, and an older firmware may not send one.

/** Key positions for a board described row by row as the x of each key.
 *
 * x is the column the key sits in on the real board, which is not the same as
 * its index in the row: the split's thumb row skips columns, and the Uni's
 * leaves a two-column hole where the trackball is. */
const posOf = (xs) => xs.flatMap((row, y) => row.map((x, col) => ({ row: y, col, x, y })));

const trans = (n) => Array(n).fill("&trans");

const KEYBOARDS = {
  // --- ZEN (split, 50 keys) -------------------------------------------------
  zen: {
    id: "zen",
    name: "ZEN",
    // Transcribed from config/info.json (LAYOUT.layout).
    xs: [
      [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14],
      [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14],
      [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14],
      [0, 1, 2, 3, 4, 5, 6, 8, 11, 12, 13, 14],
    ],
    split: true,
    // Where the right half starts. Keys left of it are drawn on the left
    // board, in its own 7-column grid; the rest on the right board.
    rightFrom: 8,
    // The red arrow caps it ships with, so the colour preview starts right.
    arrowKeys: [36, 47, 48, 49],
    // One cqw is one percent of the board's width, and each board here is one
    // half, so the key units need no adjusting.
    ku: "1cqw",
    // Only the split has photographs of its boards to show under an acrylic
    // plate. Without them the acrylic look falls back to a tinted plate.
    pcbArt: true,
    // How the little "press this key" picture is drawn. The two halves are
    // separate pieces of hardware sitting apart on the desk, and the layout's
    // own one-column gap does not look like that, so the right half is pushed
    // over and each half gets a body drawn round it.
    diagram: { maxX: 14, bodies: [[0, 6], [8, 14]], splitFrom: 8 },
    // Bindings transcribed from config/keymap.keymap. Index i is POS[i].
    // Sample data, shown until a keyboard is connected.
    sample: () => [
      ["&kp TAB", "&kp Q", "&kp W", "&kp E", "&kp R", "&kp T", "&kp Y", "&kp U", "&kp I", "&kp O", "&kp P", "&kp BSPC",
        "&mo 5", "&kp A", "&kp S", "&kp D", "&kp F", "&kp G", "&kp H", "&kp J", "&kp K", "&kp L", "&kp MINUS", "&kp ENTER",
        "&kp LSHFT", "&kp Z", "&kp X", "&kp C", "&kp V", "&kp B", "&kp DOUBLE_QUOTES", "&kp AT", "&kp N", "&kp M", "&kp COMMA", "&kp DOT", "&kp UP_ARROW", "&mt RSHFT QUESTION",
        "&mo 2", "&kp ESCAPE", "&kp LEFT_CONTROL", "&kp LALT", "&kp LEFT_COMMAND", "&mo 2", "&kp SPACE", "&kp SPACE", "&mo 3", "&kp LEFT_ARROW", "&kp DOWN_ARROW", "&kp RIGHT_ARROW"],
      ["&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&mkp LCLK", "&mo 4", "&mkp RCLK", "&trans", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp RG(LEFT_BRACKET)", "&mkp MB1", "&mkp MB3", "&mkp MB2", "&kp RG(RIGHT_BRACKET)", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp LC(UP_ARROW)", "&trans", "&trans", "&trans", "&trans", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans"],
      ["&kp ESCAPE", "&kp N1", "&kp N2", "&kp N3", "&kp N4", "&kp N5", "&kp N6", "&kp N7", "&kp N8", "&kp N9", "&kp N0", "&kp DELETE",
        "&trans", "&kp EXCL", "&kp AT", "&kp HASH", "&kp DOLLAR", "&kp PRCNT", "&kp CARET", "&kp AMPERSAND", "&kp ASTRK", "&kp LEFT_PARENTHESIS", "&kp RIGHT_PARENTHESIS", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp TILDE", "&kp LEFT_BRACE", "&kp RIGHT_BRACE", "&kp LEFT_BRACKET", "&kp RIGHT_BRACKET", "&kp SLASH",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans"],
      ["&trans", "&kp F1", "&kp F2", "&kp F3", "&kp F4", "&kp F5", "&trans", "&kp FSLH", "&kp ASTRK", "&kp KP_NUMBER_7", "&kp KP_NUMBER_8", "&kp KP_NUMBER_9",
        "&trans", "&kp F6", "&kp F7", "&kp F8", "&kp F9", "&kp F10", "&kp HOME", "&trans", "&kp MINUS", "&kp KP_NUMBER_4", "&kp KP_NUMBER_5", "&kp KP_NUMBER_6",
        "&trans", "&kp F11", "&kp F12", "&out OUT_USB", "&out OUT_BLE", "&bt BT_NXT", "&bt BT_CLR_ALL", "&trans", "&kp END", "&trans", "&kp GRAVE", "&kp KP_NUMBER_1", "&kp KP_NUMBER_2", "&kp KP_NUMBER_3",
        "&bt BT_SEL 0", "&bt BT_SEL 1", "&bt BT_SEL 2", "&bt BT_SEL 3", "&bt BT_SEL 4", "&trans", "&trans", "&trans", "&trans", "&kp KP_NUMBER_0", "&kp DOT", "&kp EQUAL"],
      trans(50),
      ["&kp ESC", "&kp F1", "&kp F2", "&kp F3", "&kp F4", "&kp F5", "&kp F6", "&kp F7", "&kp F8", "&kp F9", "&kp F10", "&kp F12",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&zen_unlock",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans"],
      trans(50),
    ],
  },

  // --- ZEN Uni (unibody, 46 keys) -------------------------------------------
  uni: {
    id: "uni",
    name: "ZEN Uni",
    // Transcribed from boards/shields/zen_uni/zen_uni-layouts.dtsi. Three full
    // rows of twelve, then a thumb row of ten: columns 6 and 7 of that row are
    // where the trackball sits, not keys that happen to be missing.
    xs: [
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [0, 1, 2, 3, 4, 5, 8, 9, 10, 11],
    ],
    split: false,
    rightFrom: null,
    arrowKeys: [34, 43, 44, 45],
    // One board, twelve columns wide instead of seven, so a cqw buys a little
    // over half as much key. Scaling the unit down by the same amount keeps
    // the text, radii and shadows the size they are on a split half; see --ku
    // in app.css for the arithmetic.
    ku: ".6cqw",
    pcbArt: false,
    // One body, and the hole in the thumb row drawn as what it is.
    diagram: { maxX: 11, bodies: [[0, 11]], splitFrom: null, ball: { x: 6, y: 3, span: 2 } },
    // Bindings transcribed from config/zen_uni.keymap.
    sample: () => [
      ["&kp TAB", "&kp Q", "&kp W", "&kp E", "&kp R", "&kp T", "&kp Y", "&kp U", "&kp I", "&kp O", "&kp P", "&kp BSPC",
        "&mo 5", "&kp A", "&kp S", "&kp D", "&kp F", "&kp G", "&kp H", "&kp J", "&kp K", "&kp L", "&kp MINUS", "&kp ENTER",
        "&kp LSHFT", "&kp Z", "&kp X", "&kp C", "&kp V", "&kp B", "&kp N", "&kp M", "&kp COMMA", "&kp DOT", "&kp UP_ARROW", "&mt RSHFT QUESTION",
        "&mo 2", "&kp ESCAPE", "&kp LEFT_CONTROL", "&kp LALT", "&kp LEFT_COMMAND", "&kp SPACE", "&mo 3", "&kp LEFT_ARROW", "&kp DOWN_ARROW", "&kp RIGHT_ARROW"],
      ["&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&mkp LCLK", "&mo 4", "&mkp RCLK", "&trans", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp RG(LEFT_BRACKET)", "&mkp MB1", "&mkp MB3", "&mkp MB2", "&kp RG(RIGHT_BRACKET)", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp LC(UP_ARROW)", "&trans", "&trans", "&trans", "&trans", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans"],
      ["&kp ESCAPE", "&kp N1", "&kp N2", "&kp N3", "&kp N4", "&kp N5", "&kp N6", "&kp N7", "&kp N8", "&kp N9", "&kp N0", "&kp DELETE",
        "&trans", "&kp EXCL", "&kp AT", "&kp HASH", "&kp DOLLAR", "&kp PRCNT", "&kp CARET", "&kp AMPERSAND", "&kp ASTRK", "&kp LEFT_PARENTHESIS", "&kp RIGHT_PARENTHESIS", "&trans",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&kp TILDE", "&kp LEFT_BRACE", "&kp RIGHT_BRACE", "&kp LEFT_BRACKET", "&kp RIGHT_BRACKET", "&kp SLASH",
        "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans", "&trans"],
      ["&bootloader", "&kp F1", "&kp F2", "&kp F3", "&kp F4", "&kp F5", "&trans", "&kp FSLH", "&kp ASTRK", "&kp KP_NUMBER_7", "&kp KP_NUMBER_8", "&kp KP_NUMBER_9",
        "&trans", "&kp F6", "&kp F7", "&kp F8", "&kp F9", "&kp F10", "&kp HOME", "&trans", "&kp MINUS", "&kp KP_NUMBER_4", "&kp KP_NUMBER_5", "&kp KP_NUMBER_6",
        "&zen_unlock", "&kp F11", "&kp F12", "&out OUT_USB", "&out OUT_BLE", "&bt BT_NXT", "&kp END", "&trans", "&kp GRAVE", "&kp KP_NUMBER_1", "&kp KP_NUMBER_2", "&kp KP_NUMBER_3",
        "&bt BT_SEL 0", "&bt BT_SEL 1", "&bt BT_SEL 2", "&bt BT_SEL 3", "&bt BT_SEL 4", "&trans", "&trans", "&kp KP_NUMBER_0", "&kp DOT", "&kp EQUAL"],
      trans(46),
      ["&kp ESC", "&kp F1", "&kp F2", "&kp F3", "&kp F4", "&kp F5", "&kp F6", "&kp F7", "&kp F8", "&kp F9", "&kp F10", "&kp F12",
        ...trans(12), ...trans(12), ...trans(10)],
    ],
  },
};

for (const kb of Object.values(KEYBOARDS)) {
  kb.pos = posOf(kb.xs);
  kb.keyCount = kb.pos.length;
  // A sample layer that is the wrong length would silently draw a board with
  // holes in it, so the transcription is checked once, here, rather than
  // discovered later as a missing key.
  for (const [i, layer] of kb.sample().entries()) {
    if (layer.length !== kb.keyCount) {
      throw new Error(`${kb.id} sample layer ${i}: ${layer.length} bindings for ${kb.keyCount} keys`);
    }
  }
}

/** The keyboard being drawn, and its key positions.
 *
 * POS is kept as its own binding rather than read through KB everywhere: it is
 * the hottest thing in the render path, and the two always change together.
 * Both are reassigned only by setKeyboard(). */
let KB = KEYBOARDS[lsGet(LS.keyboard, "zen")] ?? KEYBOARDS.zen;
let POS = KB.pos;

function setKeyboard(id) {
  if (!KEYBOARDS[id] || KB.id === id) return false;
  const was = KB;
  KB = KEYBOARDS[id];
  POS = KB.pos;
  // So the next visit opens on the board this owner actually has. Without it
  // every reload starts on the split ZEN and a Uni owner sees a keyboard that
  // is not theirs until they connect.
  lsSet(LS.keyboard, id);

  // The selection is an index into POS. Carrying one past the end of a
  // smaller board would leave the editor reading a key that is not there.
  if (state && state.sel >= KB.keyCount) {
    state.sel = 0;
    state.active = false;
  }

  // The red arrow caps are a property of the board, not of the owner's taste,
  // so they follow it -- but only while they are still the default. Once
  // someone has painted anything of their own, the paint is theirs and gets
  // left alone, even if it now names keys this board does not have.
  const paint = state?.look?.paint ?? {};
  const keys = Object.keys(paint);
  const untouched = keys.length === was.arrowKeys.length
    && was.arrowKeys.every((i) => paint[i] === ARROW_CAP);
  if (untouched) {
    // Not setLook(), which renders: this runs part-way through a change of
    // board, with the keymap still the old one's, and a render here would be
    // of a state that is true of neither. The caller renders when it is done.
    state.look = { ...state.look, paint: arrowPaint() };
    saveLook();
  }
  return true;
}

/** Which keyboard has this many keys, or null for a count neither has.
 *
 * Deliberately not a fallback to the ZEN: drawing 50 keys for a board that
 * reported 46 would put every binding after the first row under the wrong
 * key, which is worse than saying nothing. */
const keyboardForCount = (n) =>
  Object.values(KEYBOARDS).find((kb) => kb.keyCount === n)?.id ?? null;

/** Where a key is, in words. The split has two halves to name; the Uni is one
 *  board, where "left hand" would be a guess about how someone types. */
function keyWhere(index) {
  const p = POS[index];
  const left = KB.split && p.x < KB.rightFrom;
  const colN = left || !KB.split ? p.x + 1 : p.x - KB.rightFrom + 1;
  return {
    p, left, colN,
    rowN: p.y + 1,
    hand: KB.split ? (left ? "左手" : "右手") : "",
  };
}


/* Layer 4 is not a free layer. The right half's input listener has a
   `scroller { layers = <4>; }` child (boards/shields/zen/zen_right.overlay),
   so whenever this layer is on -- however it was turned on -- the trackball
   sends wheel events instead of moving the cursor. Layer 1's `I` is `&mo 4`,
   which is the intended way in, but any other key bound to layer 4 does the
   same thing. It is all &trans by default, so without a name the layer row
   would label it "空き" and invite people to use it for something else.
   Changing which layer this is means editing the overlay and rebuilding. */
const SCROLL_LAYER = 4;

const DEFAULT_LAYER_NAMES = ["ふだん", "マウス", "記号・数字", "F・テンキー", "スクロール", "ファンクション", ""];

// --- Key picker ------------------------------------------------------------

const PICKER_GROUPS = [
  { label: "文字", keys: "A B C D E F G H I J K L M N O P Q R S T U V W X Y Z".split(" ") },
  { label: "数字", keys: ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N0"] },
  { label: "記号", keys: ["MINUS", "EQUAL", "LEFT_BRACKET", "RIGHT_BRACKET", "BSLH", "SEMI", "APOS", "GRAVE", "COMMA", "DOT", "FSLH"] },
  { label: "Shift記号", keys: ["EXCL", "AT", "HASH", "DLLR", "PRCNT", "CARET", "AMPS", "ASTRK", "LPAR", "RPAR", "UNDER", "PLUS", "TILDE", "PIPE", "LBRC", "RBRC", "COLON", "DQT", "LT", "GT", "QMARK"] },
  { label: "Enter・空白", keys: ["ENTER", "SPACE", "TAB", "BSPC", "DELETE", "ESCAPE", "CAPS", "INSERT"] },
  { label: "矢印・移動", keys: ["UP", "DOWN", "LEFT", "RIGHT", "HOME", "END", "PAGE_UP", "PAGE_DOWN"] },
  { label: "F1〜F12", keys: ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"] },
  { label: "修飾キー", keys: ["LSHFT", "RSHFT", "LCTRL", "RCTRL", "LALT", "RALT", "LGUI", "RGUI"] },
  { label: "テンキー", keys: ["KP_N1", "KP_N2", "KP_N3", "KP_N4", "KP_N5", "KP_N6", "KP_N7", "KP_N8", "KP_N9", "KP_N0", "KP_DOT", "KP_SLASH", "KP_MULTIPLY", "KP_MINUS", "KP_PLUS", "KP_ENTER"] },
  { label: "音量・再生", keys: ["K_VOL_UP", "K_VOL_DN", "K_MUTE", "K_PLAY_PAUSE", "K_NEXT", "K_PREV"] },
  // 半角/全角 is deliberately absent: it is not a key of its own, it is the
  // same HID code as ` (GRAVE). Labelling it here would rename the backtick
  // for everyone on a US layout, so the note says where to find it instead.
  {
    label: "日本語入力",
    keys: ["INT_MUHENKAN", "INT_HENKAN", "INT_KANA", "LANG2", "LANG1", "INT_RO", "INT_YEN"],
    note: "日本語配列（JIS）のキーです。パソコン側が日本語キーボードとして認識しているときだけ働きます。「英数」「かな」は Mac 用です。<br><b>半角/全角（漢字）を設定したいときは、このカテゴリではなく「記号」の ` を選んでください。</b>キーボードから見れば同じキーで、半角/全角になるか ` になるかはパソコン側の設定が決めます。",
  },
];

// Spoken-out names, for tooltips and the plain-Japanese sentence under a key.
const FRIENDLY = {
  ENTER: "Enter（改行）", SPACE: "スペース", TAB: "Tab", BSPC: "BackSpace（1文字消す）", DELETE: "Delete", ESCAPE: "Esc", ESC: "Esc",
  CAPS: "CapsLock", INSERT: "Insert", UP: "上矢印", DOWN: "下矢印", LEFT: "左矢印", RIGHT: "右矢印",
  UP_ARROW: "上矢印", DOWN_ARROW: "下矢印", LEFT_ARROW: "左矢印", RIGHT_ARROW: "右矢印",
  HOME: "Home", END: "End", PAGE_UP: "PageUp", PAGE_DOWN: "PageDown",
  LSHFT: "Shift", RSHFT: "右Shift", LCTRL: "Ctrl", LEFT_CONTROL: "Ctrl", RCTRL: "右Ctrl", LALT: "Alt / Option", RALT: "右Alt",
  LGUI: "Cmd / Win", LEFT_COMMAND: "Cmd / Win", RGUI: "右Cmd / Win",
  K_VOL_UP: "音量を上げる", K_VOL_DN: "音量を下げる", K_MUTE: "消音", K_PLAY_PAUSE: "再生 / 一時停止", K_NEXT: "次の曲", K_PREV: "前の曲",
  // Where the key sits on a JIS board, rather than what it does: what it
  // does depends on the IME, but the position is the same everywhere.
  INT_MUHENKAN: "無変換（スペースの左）", INT_HENKAN: "変換（スペースの右）",
  INT_KANA: "カタカナ/ひらがな", LANG2: "英数（Mac）", LANG1: "かな（Mac）",
  INT_RO: "ろ（右Shiftの左）", INT_YEN: "¥（BackSpaceの左）",
};

// What a keycode prints on a keycap. ZMK's names read fine once you know them
// and are opaque before that: DLLR, ASTRK and LBRC are "$", "*" and "{" to
// anyone who has ever looked at a keyboard.
const PRETTY = {
  TAB: "Tab", ENTER: "⏎", BSPC: "⌫", DELETE: "Del", ESCAPE: "Esc", ESC: "Esc", SPACE: "␣", CAPS: "Caps",
  UP_ARROW: "↑", DOWN_ARROW: "↓", LEFT_ARROW: "←", RIGHT_ARROW: "→", UP: "↑", DOWN: "↓", LEFT: "←", RIGHT: "→",
  LSHFT: "⇧", RSHFT: "右⇧", LEFT_CONTROL: "Ctrl", LCTRL: "Ctrl", RCTRL: "右Ctrl", LALT: "Alt", RALT: "右Alt",
  LEFT_COMMAND: "⌘", LGUI: "⌘", RGUI: "右⌘", MINUS: "-", EQUAL: "=", COMMA: ",", DOT: ".", SLASH: "/", FSLH: "/",
  BSLH: "\\", SEMI: ";", APOS: "'", GRAVE: "`", TILDE: "~", DOUBLE_QUOTES: '"', DQT: '"', QUESTION: "?", QMARK: "?",
  EXCL: "!", AT: "@", HASH: "#", DOLLAR: "$", DLLR: "$", PRCNT: "%", CARET: "^", AMPERSAND: "&", AMPS: "&", ASTRK: "*",
  LEFT_PARENTHESIS: "(", RIGHT_PARENTHESIS: ")", LPAR: "(", RPAR: ")", LEFT_BRACE: "{", RIGHT_BRACE: "}",
  LBRC: "{", RBRC: "}", LEFT_BRACKET: "[", RIGHT_BRACKET: "]", UNDER: "_", PLUS: "+", PIPE: "|", COLON: ":",
  LT: "<", GT: ">", HOME: "Home", END: "End", PAGE_UP: "PgUp", PAGE_DOWN: "PgDn", INSERT: "Ins",
  KP_DOT: ".", KP_SLASH: "/", KP_MULTIPLY: "*", KP_MINUS: "-", KP_PLUS: "+", KP_ENTER: "⏎",
  K_VOL_UP: "音量+", K_VOL_DN: "音量−", K_MUTE: "消音", K_PLAY_PAUSE: "⏯", K_NEXT: "⏭", K_PREV: "⏮",
  // Keyed by one alias each; PRETTY_BY_VALUE covers the rest, so a keyboard
  // reporting INT5 or LANG1 still shows these rather than the bare name.
  INT_MUHENKAN: "無変換", INT_HENKAN: "変換", INT_KANA: "カナ", LANG2: "英数", LANG1: "かな",
  INT_RO: "ろ", INT_YEN: "¥",
};

// The same labels keyed by keycode VALUE rather than by name. ZMK has several
// aliases per key and the firmware reports whichever one its own reverse table
// prefers -- RET, SPC, LARW, CMMA -- which is rarely the spelling above.
// Matching on the string alone let those fall through to the raw name and get
// cut off mid-word on the keycap: BK…, LS…, CM…, DA….
const PRETTY_BY_VALUE = (() => {
  const map = new Map();
  for (const [name, label] of Object.entries(PRETTY)) {
    const value = KEYCODE_VALUES[name];
    if (value !== undefined && !map.has(value)) map.set(value, label);
  }
  return map;
})();
const FRIENDLY_BY_VALUE = (() => {
  const map = new Map();
  for (const [name, label] of Object.entries(FRIENDLY)) {
    const value = KEYCODE_VALUES[name];
    if (value !== undefined && !map.has(value)) map.set(value, label);
  }
  return map;
})();

const MOD_SYM = { C: "Ctrl", S: "⇧", A: "Alt", G: "⌘" };
const MOD_WORD = { C: "Ctrl", S: "Shift", A: "Alt", G: "Cmd" };
const MOUSE = { LCLK: "左クリック", MB1: "左クリック", RCLK: "右クリック", MB2: "右クリック", MCLK: "中クリック", MB3: "中クリック", MB4: "戻る", MB5: "進む" };
const MOUSE_SHORT = { LCLK: "左", MB1: "左", RCLK: "右", MB2: "右", MCLK: "中", MB3: "中", MB4: "戻る", MB5: "進む" };
const LAYER_MODE = {
  mo: { label: "押している間だけ", sub: "離すと元のレイヤーに戻る", tag: "押す間", wave: "M2 16h14v-12h22v12h24" },
  tog: { label: "押すたびにオン/オフ", sub: "もう一度押すと元に戻る", tag: "切替", wave: "M2 16h10v-12h22v12h28" },
  to: { label: "そのレイヤーに移る", sub: "戻るには別のキーで移る", tag: "移動", wave: "M2 16h10v-12h50" },
  sl: { label: "次の1回だけ", sub: "次のキーを押したら戻る", tag: "1回", wave: "M2 16h10v-12h14l4 12h32" },
};
const HOLDS = [
  { id: "LSHFT", label: "Shift" }, { id: "LCTRL", label: "Ctrl" },
  { id: "LALT", label: "Alt / Option" }, { id: "LGUI", label: "Cmd / Win" },
];
const HOLD_NAME = { LSHFT: "Shift", RSHFT: "Shift", LCTRL: "Ctrl", RCTRL: "Ctrl", LALT: "Alt", RALT: "Alt", LGUI: "Cmd", RGUI: "Cmd" };

const ICON = {
  kp: "M5 19l7-14 7 14M8 14h8",
  zen_macro: "M13 3L5 14h6l-1 7 8-11h-6z",
  mt: "M12 4l7 8h-4v7H9v-7H5z",
  lt: "M12 2l7 4-7 4-7-4zM5 11l7 4 7-4M12 22v-5M9.5 19.5l2.5-2.5 2.5 2.5",
  layer: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  mkp: "M7 9a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0zM12 4v5",
  bt: "M7 7l10 10-5 5V2l5 5L7 17",
  out: "M4 8h13l-3-3M20 16H7l3 3",
  trans: "M12 4v12M7 11l5 5 5-5M4 20h16",
  none: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  keyboard: "M3 7h18v11H3zM7 11h1M11 11h1M15 11h1M8 15h8",
  check: "M5 12l5 5L20 7",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  usb: "M9 3v6M15 3v6M7 9h10v4a5 5 0 0 1-5 5 5 5 0 0 1-5-5zM12 18v3",
  close: "M6 6l12 12M18 6L6 18",
  trash: "M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13",
  undo: "M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  reset: "M4 4v6h6M4.5 15a8 8 0 1 0 2-8.5L4 10",
  cards: "M4 5h16v11H4zM2 19h20",
  // The three "h.01" segments are the paint wells: a zero-length stroke with
  // a round cap draws a dot, so the whole palette stays one path.
  palette: "M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4.2-4-7.6-9-7.6zM7.5 11.5h.01M10.5 7.5h.01M15.5 8.5h.01",
  warn: "M12 4l9 16H3zM12 10v4M12 17h.01",
  arrow: "M5 12h12M13 7l5 5-5 5",
  up: "M12 19V5M5 12l7-7 7 7",
  plus: "M12 5v14M5 12h14",
  download: "M12 4v11M7 10l5 5 5-5M4 19h16",
  upload: "M12 15V4M7 9l5-5 5 5M4 19h16",
  pointer: "M5 3l6 16 2.5-6.5L20 10z",
  scroll: "M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4",
  auto: "M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2",
  combo: "M4 6h6v6H4zM14 6h6v6h-6zM10 9h4M12 12v4M8 20h8",
  mousetab: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8.5 9.5a4 4 0 0 1 4-2.5",
  shuffle: "M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
  search: "",
};

// Traced from the handoff assets (assets/ZEN-logo.svg, assets/Zlogo.svg).
// Inline rather than <img> so the mark can take currentColor in dark mode.
const LOGO = {
  zen: { w: 344, h: 105, d: "M271.099 0C273.28 0 275.351 0.839805 276.918 2.40625L294.823 20.3105C296.39 21.8772 297.229 23.9494 297.229 26.1309V84.7822C297.23 89.0374 300.697 92.4527 304.9 92.4531H323.457C327.712 92.4529 331.128 88.9855 331.128 84.7822V6.27246C331.128 4.52282 331.807 2.99422 332.938 1.86328C334.012 0.788977 335.483 0.111252 337.121 0.0546875L337.129 0.0537109V0.0546875H337.347C340.793 0.0548878 343.619 2.82382 343.619 6.32715V78.3184L343.673 78.2646V78.8682C343.673 81.0495 342.833 83.1209 341.267 84.6875L323.362 102.592C321.796 104.158 319.724 104.998 317.543 104.998H310.869C308.688 104.998 306.616 104.158 305.05 102.592L287.145 84.6875C285.578 83.1209 284.738 81.0494 284.738 78.8682V20.2168C284.738 15.9613 281.271 12.545 277.067 12.5449H258.892C254.636 12.5451 251.22 16.0133 251.22 20.2168V98.7256C251.22 102.173 248.395 104.998 244.947 104.998C241.501 104.998 238.675 102.229 238.675 98.7256V26.1309C238.675 24.0047 239.514 21.8779 241.081 20.3105L258.985 2.40625C260.552 0.839631 262.624 7.82977e-05 264.806 0H271.099ZM78.7598 0.0546875C80.941 0.054801 83.0125 0.894348 84.5791 2.46094L102.483 20.3652C104.05 21.9319 104.89 24.0042 104.89 26.1855V32.8584C104.89 33.8096 104.721 34.7056 104.387 35.5986L104.388 35.5996C103.995 36.7209 103.324 37.7814 102.489 38.6719L84.5791 56.583C83.0125 58.1495 80.9409 58.9891 78.7598 58.9893H19.999C15.7437 58.9895 12.3283 62.4569 12.3281 66.6602V84.4893L12.4902 84.4355V84.7822C12.4904 89.0376 15.9587 92.4541 20.1621 92.4541H98.7256C102.17 92.4541 104.998 95.2212 104.998 98.6719C104.998 100.421 104.319 101.95 103.188 103.081C102.057 104.213 100.474 104.891 98.7803 104.891H26.1309C24.0047 104.891 21.8778 104.052 20.3105 102.484L2.40625 84.5791C0.839687 83.0125 9.78765e-05 80.941 0 78.7598V71.7607C0 71.6157 0.000590167 71.4317 0.0546875 71.2412V70.5127C0.0546863 70.487 0.0539169 70.4268 0.0644531 70.3633C0.0706053 70.3264 0.084808 70.2715 0.114258 70.2148C0.118269 70.1529 0.129143 70.0691 0.163086 69.9795V69.916C0.163086 69.8904 0.162336 69.8302 0.172852 69.7666C0.180674 69.7196 0.199577 69.6427 0.25 69.5713C0.358045 69.3056 0.465546 69.0894 0.569336 68.8818C0.627031 68.7665 0.684411 68.6656 0.738281 68.5713C0.787678 68.4848 0.832918 68.4024 0.878906 68.3125C0.893388 68.251 0.92146 68.1941 0.951172 68.1494C0.982351 68.1027 1.02435 68.0556 1.07715 68.0146C1.07947 68.0105 1.0812 68.0061 1.08301 68.0029C1.10358 67.9681 1.12851 67.9362 1.14941 67.9111C1.18057 67.8737 1.21572 67.8374 1.24219 67.8105C1.3708 67.5724 1.55089 67.3934 1.70117 67.2432C1.7743 67.17 1.84908 67.0826 1.93164 66.9863C2.01152 66.8931 2.10011 66.7905 2.18945 66.7012L20.0938 48.7959C21.6604 47.2293 23.7318 46.3897 25.9131 46.3896H84.6729C88.9282 46.3896 92.3443 42.922 92.3447 38.7188V20.1631C92.3447 15.9075 88.8764 12.4912 84.6729 12.4912H17.5576C15.9076 12.4911 14.4359 11.7513 13.3662 10.6816C12.2345 9.5499 11.5567 7.9666 11.5566 6.27246C11.5569 2.8821 14.2145 0.167754 17.5498 0.0546875H78.7598ZM217.981 46.3359C221.426 46.3359 224.254 49.1031 224.254 52.5537C224.254 54.3033 223.575 55.832 222.444 56.9629C221.313 58.0943 219.73 58.7724 218.036 58.7725H139.581C135.326 58.7726 131.909 62.2399 131.909 66.4434V84.6602L131.896 84.6982L131.855 84.8203C131.876 89.0579 135.336 92.454 139.526 92.4541H218.036C221.481 92.4543 224.309 95.2213 224.309 98.6719C224.309 100.421 223.63 101.95 222.499 103.081C221.367 104.213 219.784 104.891 218.09 104.891H145.495C143.369 104.891 141.242 104.052 139.675 102.484L121.771 84.5791C120.204 83.0125 119.364 80.941 119.364 78.7598V72.4658C119.364 70.2846 120.204 68.2131 121.771 66.6465L139.675 48.7422C141.241 47.1755 143.314 46.336 145.495 46.3359H217.981ZM218.09 0.0546875C221.536 0.0546875 224.362 2.8237 224.362 6.32715C224.362 8.07673 223.684 9.60545 222.553 10.7363C221.421 11.8677 219.838 12.5449 218.145 12.5449H139.635C135.379 12.5451 131.964 16.0134 131.964 20.2168V40.7803C131.964 42.5296 131.285 44.0577 130.154 45.1885C129.022 46.3201 127.439 46.998 125.745 46.998C122.299 46.9979 119.473 44.2288 119.473 40.7256V29.7451H119.364V26.1855C119.364 24.0594 120.203 21.9325 121.771 20.3652L139.675 2.46094C141.241 0.894286 143.314 0.0547345 145.495 0.0546875H218.09Z" },
  z: { w: 105, h: 105, d: "M78.7598 0C80.941 0.000113525 83.0125 0.839661 84.5791 2.40625L102.483 20.3105C104.05 21.8772 104.89 23.9494 104.89 26.1309V32.8037C104.89 33.755 104.721 34.6508 104.387 35.5439L104.388 35.5449C103.995 36.6663 103.324 37.7266 102.489 38.6172L84.5791 56.5283C83.0125 58.0949 80.941 58.9345 78.7598 58.9346H19.999C15.7437 58.9348 12.3283 62.4022 12.3281 66.6055V84.4346L12.4902 84.3809V84.7275C12.4902 88.9831 15.9586 92.3994 20.1621 92.3994H98.7256C102.17 92.3994 104.998 95.1665 104.998 98.6172C104.998 100.367 104.319 101.895 103.188 103.026C102.057 104.158 100.474 104.836 98.7803 104.836H26.1309C24.0046 104.836 21.8779 103.997 20.3105 102.43L2.40625 84.5244C0.839599 82.9577 3.91485e-06 80.8865 0 78.7051V71.7061C0 71.5609 0.000494462 71.3771 0.0546875 71.1865V70.458C0.0546863 70.4323 0.0538546 70.3722 0.0644531 70.3086C0.0706157 70.2716 0.0847057 70.2169 0.114258 70.1602C0.118274 70.0981 0.129047 70.0146 0.163086 69.9248V69.8613C0.163086 69.8357 0.162274 69.7756 0.172852 69.7119C0.180683 69.6649 0.199447 69.5881 0.25 69.5166C0.358096 69.2508 0.4655 69.0348 0.569336 68.8271C0.627087 68.7117 0.684365 68.611 0.738281 68.5166C0.787731 68.4301 0.832867 68.3478 0.878906 68.2578C0.893416 68.1962 0.921396 68.1394 0.951172 68.0947C0.982386 68.048 1.02427 68.0009 1.07715 67.96C1.07954 67.9557 1.08113 67.9514 1.08301 67.9482C1.10364 67.9134 1.12847 67.8816 1.14941 67.8564C1.18064 67.819 1.2157 67.7827 1.24219 67.7559C1.37085 67.5177 1.55086 67.3388 1.70117 67.1885C1.77435 67.1153 1.84901 67.028 1.93164 66.9316C2.01157 66.8384 2.10005 66.7359 2.18945 66.6465L20.0938 48.7412C21.6604 47.1746 23.7318 46.335 25.9131 46.335H84.6729C88.9283 46.335 92.3445 42.8675 92.3447 38.6641V20.1084C92.3447 15.8528 88.8764 12.4365 84.6729 12.4365H17.5576C15.9075 12.4365 14.4359 11.6967 13.3662 10.627C12.2344 9.49513 11.5566 7.91205 11.5566 6.21777C11.5569 2.82741 14.2145 0.113061 17.5498 0H78.7598Z" },
};

const ROLES = [
  { id: "kp", label: "文字・記号を入力", sub: "A、1、Enter、ショートカットなど" },
  { id: "mt", label: "長押しで別のキー", sub: "長押しでShift、短く押すと文字" },
  { id: "layer", label: "レイヤーを切り替え", sub: "Fnキーのような動き" },
  { id: "lt", label: "長押しでレイヤー", sub: "長押しでレイヤー切替、短く押すと文字" },
  { id: "mkp", label: "マウスのボタン", sub: "クリック・戻る・進む" },
  { id: "bt", label: "Bluetoothの接続先", sub: "つなぐ機器を選ぶ" },
  { id: "out", label: "USB / Bluetooth 切替", sub: "キー入力の送り先" },
  // Only offered when the keyboard has macro slots; see rolesForKeyboard().
  { id: "zen_macro", label: "マクロを実行", sub: "決めておいたキーを順に送る", needsMacro: true },
  // Needs firmware that can be locked, which is the same firmware that can be
  // reached over Bluetooth at all. Older firmware gets it greyed out rather
  // than removed; see roleUnavailable().
  { id: "zen_unlock", label: "Bluetoothの接続キー", sub: "このキーを押すとパソコンから見つけてもらえる", needsLock: true },
  { id: "trans", label: "下のレイヤーと同じ", sub: "このレイヤーでは何も決めない" },
  { id: "none", label: "何もしない", sub: "キーを無効にする" },
];

// Macros are different from the rest: they need slots and an editor tab that
// only exist on a live connection, so with none there is nothing to offer.
const rolesForKeyboard = () => ROLES.filter((r) => !r.needsMacro || state.macroRuntime);

/** Why this role cannot be chosen right now, or "" when it can.
 *
 * The connect key is greyed out rather than dropped from the list. It used to
 * be dropped, and someone who had read that the key exists had no way to tell
 * whether they were looking in the wrong place or needed to do something --
 * which is exactly the question that reached us. A reason answers it.
 *
 * `supportsLock` is undefined, not false, on firmware too old to answer
 * GET_STATUS at all. That is older still, so it belongs on the same side:
 * offering the role there would only produce a failed save. With nothing
 * connected there is no firmware to judge, and the list stays complete. */
function roleUnavailable(r) {
  if (!r.needsLock || !state.client) return "";
  return state.status?.supportsLock ? "" : "キーボードのファームウェアを更新すると使えます";
}

const MOUSE_BODY = "M7 9a5 5 0 0 1 10 0v6a5 5 0 0 1-10 0zM12 4v5M7 9h10";
const MOUSE_OPTS = [
  { v: "LCLK", label: "左クリック", fill: "M7.2 8.6a4.8 4.8 0 0 1 4.8-4.4V9H7.2z" },
  { v: "RCLK", label: "右クリック", fill: "M12 4.2a4.8 4.8 0 0 1 4.8 4.4V9H12z" },
  { v: "MCLK", label: "中クリック", fill: "M11 5h2v3h-2z" },
  { v: "MB4", label: "戻る", fill: "M2 12l3-2.5v5z" },
  { v: "MB5", label: "進む", fill: "M22 12l-3-2.5v5z" },
];
const BT_OPTS = [
  { v: "BT_SEL 0", label: "接続先 1" }, { v: "BT_SEL 1", label: "接続先 2" }, { v: "BT_SEL 2", label: "接続先 3" },
  { v: "BT_SEL 3", label: "接続先 4" }, { v: "BT_SEL 4", label: "接続先 5" },
  { v: "BT_NXT", label: "次の接続先へ", d: "M5 12h12M13 7l5 5-5 5" },
  { v: "BT_PRV", label: "前の接続先へ", d: "M19 12H7M11 7l-5 5 5 5" },
  { v: "BT_CLR", label: "今の登録を消す", d: ICON.trash },
  { v: "BT_CLR_ALL", label: "全部の登録を消す", d: ICON.trash + "M10 11v6M14 11v6" },
];
const OUT_OPTS = [
  { v: "OUT_USB", label: "USBへ送る", d: ICON.usb },
  { v: "OUT_BLE", label: "Bluetoothへ送る", d: ICON.bt },
  { v: "OUT_TOG", label: "押すたびに切替", d: ICON.out },
];

// --- Theme -----------------------------------------------------------------

const DEFAULT_ACCENT = "#F0512B";
const SWATCHES = ["#F0512B", "#1D2433", "#5B6B86", "#2F6FEB", "#1F9AA8", "#3E9D63", "#7A5AF0", "#D6457E"];
const PALETTE = {
  light: {
    page: "radial-gradient(55% 45% at 12% 8%, rgba(255,255,255,.95) 0%, rgba(255,255,255,0) 70%), radial-gradient(45% 40% at 92% 18%, rgba(196,210,226,.9) 0%, rgba(196,210,226,0) 70%), radial-gradient(50% 45% at 70% 95%, rgba(214,222,232,.9) 0%, rgba(214,222,232,0) 70%), linear-gradient(165deg, #EDF1F5 0%, #DCE3EB 100%)",
    bg: "#E6EBF1", surface: "rgba(255,255,255,.58)", fill: "rgba(255,255,255,.42)", fill2: "rgba(225,231,239,.72)",
    "line-soft": "rgba(21,27,43,.06)", line: "rgba(21,27,43,.09)", "line-strong": "rgba(21,27,43,.18)", mute: "#9AA3B3",
    ink: "#151B2B", ink2: "#4A5368", ink3: "#7E879A",
    "case-frame": "#9CA3AE", thumb: "#FFFFFF",
    "cap-orange": "#D9483B", "cap-orange-bd": "#C23D31", "cap-orange-edge": "#9E3127",
    "cap-edge": "rgba(21,27,43,.12)", "case-rim": "rgba(255,255,255,.95)",
    inv: "#151B2B", "inv-fg": "#FFFFFF", "inv-hover": "#29324A", "danger-tint": "rgba(226,78,27,.10)",
    acrylic: "linear-gradient(150deg, rgba(255,255,255,.62) 0%, rgba(255,255,255,.22) 55%, rgba(255,255,255,.38) 100%)",
    "acrylic-edge": "rgba(255,255,255,.28)",
    "glass-hi": "rgba(255,255,255,.85)", "glass-shadow": "rgba(28,40,64,.38)",
    bar: "linear-gradient(180deg, rgba(21,27,43,.82) 0%, rgba(21,27,43,.92) 100%)",
    "lcd-bg": "rgba(255,255,255,.45)", "lcd-bd": "rgba(21,27,43,.10)", "lcd-ink": "#2E3649",
    "accent-ink": "color-mix(in srgb, var(--accent) 80%, #000000)",
    "accent-tint": "color-mix(in srgb, var(--accent) 9%, rgba(255,255,255,.7))",
    "accent-soft": "color-mix(in srgb, var(--accent) 28%, rgba(255,255,255,.8))",
  },
  dark: {
    page: "radial-gradient(55% 45% at 12% 8%, rgba(88,104,140,.35) 0%, rgba(88,104,140,0) 70%), radial-gradient(45% 40% at 92% 22%, rgba(60,78,112,.45) 0%, rgba(60,78,112,0) 70%), linear-gradient(165deg, #121722 0%, #0B0E15 100%)",
    bg: "#10141D", surface: "rgba(34,41,58,.55)", fill: "rgba(255,255,255,.04)", fill2: "rgba(255,255,255,.07)",
    "line-soft": "rgba(255,255,255,.06)", line: "rgba(255,255,255,.10)", "line-strong": "rgba(255,255,255,.20)", mute: "#5F6A7E",
    ink: "#EEF2F8", ink2: "#B5BECD", ink3: "#8792A5",
    "case-frame": "#4B5363", thumb: "#EEF2F8",
    "cap-orange": "#C8443A", "cap-orange-bd": "#B03B32", "cap-orange-edge": "#6E2620",
    "cap-edge": "rgba(0,0,0,.45)", "case-rim": "rgba(255,255,255,.22)",
    inv: "#EEF2F8", "inv-fg": "#151B2B", "inv-hover": "#D5DCE7", "danger-tint": "rgba(226,78,27,.18)",
    acrylic: "linear-gradient(150deg, rgba(255,255,255,.12) 0%, rgba(255,255,255,.03) 55%, rgba(255,255,255,.08) 100%)",
    "acrylic-edge": "rgba(255,255,255,.05)",
    "glass-hi": "rgba(255,255,255,.12)", "glass-shadow": "rgba(0,0,0,.6)",
    bar: "linear-gradient(180deg, rgba(21,27,43,.86) 0%, rgba(21,27,43,.94) 100%)",
    "lcd-bg": "rgba(255,255,255,.06)", "lcd-bd": "rgba(255,255,255,.12)", "lcd-ink": "#D5DCE7",
    "accent-ink": "color-mix(in srgb, var(--accent) 60%, #FFFFFF)",
    "accent-tint": "color-mix(in srgb, var(--accent) 20%, transparent)",
    "accent-soft": "color-mix(in srgb, var(--accent) 42%, transparent)",
  },
};

// --- Keyboard colours (the "カラー" tab) -------------------------------------
//
// Purely cosmetic and purely local: this is the user telling the app what
// their own ZEN looks like, so the picture on screen matches the thing on the
// desk. None of it is ever sent to the keyboard.

const MODELS = {
  white: { label: "ホワイト", body: "#F4F4F2", plate: "#F4F4F2", bumper: "#9CA3AE", cap: "#F4F4F2", ball: "#F4F4F2" },
  black: { label: "ブラック", body: "#1C1D20", plate: "#1C1D20", bumper: "#1E1F22", cap: "#2A2B2E", ball: "#2A2B2E" },
};
// Twelve colours, the same twelve in the same order on every row, so the rows
// line up and a colour means the same thing wherever you meet it. The values
// differ per material: bumpers are saturated, balls glossy, keycaps the muted
// shades moulded resin actually comes in. Anything outside these twelve is
// what the colour picker and 最近使った色 are for.
const BUMPERS = [
  ["ホワイト", "#F1F1EE"], ["グレー", "#9CA3AE"], ["チャコール", "#5A5F68"], ["ブラック", "#1E1F22"],
  ["レッド", "#D9483B"], ["オレンジ", "#E8833A"], ["イエロー", "#E9C53A"], ["グリーン", "#7CCBAA"],
  ["スカイ", "#7EC3E8"], ["ブルー", "#3D7BD9"], ["パープル", "#8C6FD1"], ["ピンク", "#E58BB0"],
];
const BALLS = [
  ["ホワイト", "#F4F4F2"], ["グレー", "#A8ADB5"], ["チャコール", "#5E626A"], ["ブラック", "#2A2B2E"],
  ["レッド", "#D9483B"], ["オレンジ", "#E8833A"], ["イエロー", "#E9C53A"], ["グリーン", "#4FA36B"],
  ["スカイ", "#7EC3E8"], ["ブルー", "#3D7BD9"], ["パープル", "#8C6FD1"], ["ピンク", "#E58BB0"],
];
const CAPS = [
  ["ホワイト", "#F4F4F2"], ["グレー", "#D9DBDF"], ["チャコール", "#55585F"], ["ブラック", "#2A2B2E"],
  ["レッド", "#D9483B"], ["オレンジ", "#F6C9B4"], ["イエロー", "#EFE3B0"], ["グリーン", "#BFE3D2"],
  ["スカイ", "#C6DDF2"], ["ブルー", "#27324A"], ["パープル", "#D7CCF0"], ["ピンク", "#F2C4D5"],
];
// Painting one key is still choosing a keycap, so it is the same twelve.
const BRUSHES = CAPS;
// The top plate, when it is painted rather than acrylic. Lighter than the
// bumper of the same name: a wide flat surface reads darker than a thin edge.
const PLATES = [
  ["ホワイト", "#F4F4F2"], ["グレー", "#B9BEC6"], ["チャコール", "#3A3C42"], ["ブラック", "#1C1D20"],
  ["レッド", "#C8473C"], ["オレンジ", "#E8915A"], ["イエロー", "#EBD38A"], ["グリーン", "#9ED6BE"],
  ["スカイ", "#A9D2EE"], ["ブルー", "#3D7BD9"], ["パープル", "#B3A2E0"], ["ピンク", "#F2C4D3"],
];
// Acrylic is tinted, not painted, so the first four are the smoke shades the
// sheet comes in rather than white/grey/charcoal/black, and "クリア" is the
// absence of a tint. Both acrylics use the same twelve.
const ACRYLS = [
  ["クリア", "NONE"], ["ライトスモーク", "#9AA1AC"], ["スモーク", "#3A3F48"], ["ブラックスモーク", "#15171B"],
  ["レッド", "#D9483B"], ["オレンジ", "#F0512B"], ["イエロー", "#E9C53A"], ["グリーン", "#4FA36B"],
  ["アクア", "#3FB7C9"], ["ブルー", "#3D7BD9"], ["パープル", "#8C6FD1"], ["ピンク", "#E58BB0"],
];

// The four arrow keys ship with red caps, so they start painted. Which
// positions those are is a property of the board, so it comes from KB; the
// colour is the same on both.
const ARROW_CAP = "#D9483B";
const arrowPaint = () => Object.fromEntries(KB.arrowKeys.map((i) => [i, ARROW_CAP]));
const DEFAULT_LOOK = {
  model: "white", bumper: "#9CA3AE", cap: "#F4F4F2", ball: "#F4F4F2",
  // The top plate is either painted (`plate`) or acrylic (`tint`, "NONE" for
  // untinted); `mat` says which of the two is on show.
  mat: "solid", plate: "#F4F4F2", tint: "NONE",
  paint: arrowPaint(),
  brush: ARROW_CAP, reflect: true,
};

// --- おすすめ配色 -----------------------------------------------------------
//
// A configuration is proposed entirely here, offline: nothing is asked of a
// server, and nothing is invented. Recipes are written as *indices into the
// twelve families*, so whatever comes out can be bought -- look the index up
// in CAPS/BUMPERS/BALLS and you have a part that exists.
//
//   base = キーキャップ（全体） / sub = バンパー / accent = 矢印キー
//   ball = トラックボール      / plate = 天板の素材
//
// A family repeated in a list is simply more likely to come up; that is the
// only weighting there is.
const MOODS = {
  spring: { label: "春", base: [0, 11, 0, 7], sub: [11, 0, 7, 1], accent: [11, 7, 6, 10], ball: [0, 11, 7], plate: ["solid", "solid", "frost"] },
  summer: { label: "夏", base: [0, 8, 0], sub: [8, 9, 0], accent: [5, 6, 8, 9], ball: [0, 8, 9, 6], plate: ["clear", "clear", "solid"] },
  autumn: { label: "秋", base: [5, 6, 2, 0], sub: [5, 2, 3, 4], accent: [4, 5, 6], ball: [5, 4, 2], plate: ["solid", "solid", "frost"] },
  winter: { label: "冬", base: [0, 2, 3, 1], sub: [1, 3, 0, 9], accent: [8, 9, 4, 0], ball: [0, 8, 1], plate: ["frost", "solid", "solid"] },
  trend: { label: "トレンド", base: [0, 1, 0, 10, 7], sub: [2, 1, 0, 10], accent: [10, 7, 5, 11, 4, 9], ball: [0, 1, 10, 7], plate: ["solid", "frost", "clear"] },
  calm: { label: "落ち着き", base: [0, 1, 2, 3], sub: [1, 2, 3, 0], accent: [2, 3, 0, 9], ball: [0, 1, 2, 3], plate: ["solid", "solid", "frost"] },
};
// The painted plate that goes with each keycap family, and the acrylic tint
// that goes with each bumper family. Both are indexed by family, like MOODS.
const PLATE_FOR = ["#F4F4F2", "#B9BEC6", "#3A3C42", "#1C1D20", "#F4F4F2", "#F4F4F2", "#EBD38A", "#9ED6BE", "#A9D2EE", "#3A3C42", "#F4F4F2", "#F2C4D3"];
const TINT_FOR = ACRYLS.map(([, hex]) => hex);

function seasonNow() {
  const m = new Date().getMonth() + 1;
  return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
}

/** How far apart two keycap colours are, as a plain RGB distance. Good enough
 *  to answer the only question asked of it: would the arrow keys disappear
 *  into the rest of the board? */
function capDist(a, b) {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const d = (shift) => ((x >> shift) & 255) - ((y >> shift) & 255);
  return Math.sqrt(d(16) ** 2 + d(8) ** 2 + d(0) ** 2);
}

/** Draw one configuration from @p moodKey ("any" picks a mood at random).
 *  Rerolls a result identical to @p prevSig, or one whose arrow keys would
 *  vanish into the other caps -- but gives up rather than loop, because a
 *  narrow mood may have nothing else to offer. */
function recipeFor(moodKey, prevSig) {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  for (let tries = 0; tries < 24; tries++) {
    const key = moodKey === "any" ? pick(Object.keys(MOODS)) : moodKey;
    const mood = MOODS[key];
    const base = pick(mood.base);
    const sub = pick(mood.sub);
    const apart = mood.accent.filter((a) => a !== base && a !== sub);
    const accent = pick(apart.length ? apart : mood.accent);
    const ball = Math.random() < 0.4 ? accent : pick(mood.ball);
    const mat = pick(mood.plate);
    const sig = [key, base, sub, accent, ball, mat].join("-");
    const last = tries === 23;
    if (!last && sig === prevSig) continue;
    if (!last && capDist(CAPS[base][1], CAPS[accent][1]) < 50) continue;
    return { key, base, sub, accent, ball, mat, sig };
  }
}

/** Plain (non-gamma) brightness, which is what "does black text read on this
 *  keycap?" actually wants -- the WCAG curve pushes mid greys the wrong way. */
function hexLum(hex) {
  const n = parseInt((hex || "#FFFFFF").slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/** A keycap painted @p hex, with its legend, edge and shadow derived from it. */
function capLook(hex, style) {
  const legend = hexLum(hex) < 0.55 ? "#FFFFFF" : "#151B2B";
  const muted = style === "trans" || style === "none";
  return {
    bg: hex,
    bs: "solid",
    bd: `color-mix(in srgb, ${hex} 86%, #000000)`,
    fg: muted ? `color-mix(in srgb, ${legend} 38%, transparent)` : legend,
    tagFg: `color-mix(in srgb, ${legend} 70%, transparent)`,
    shadow: `inset 0 calc(var(--ku) * -.55) 0 rgba(0,0,0,.06), 0 calc(var(--ku) * .45) 0 color-mix(in srgb, ${hex} 68%, #000000), 0 calc(var(--ku) * 1.2) calc(var(--ku) * 1.6) calc(var(--ku) * -1) rgba(23,22,20,.35)`,
  };
}
const validHex = (h) => /^#?[0-9A-Fa-f]{6}$/.test((h || "").trim());
const normHex = (h) => "#" + h.trim().replace(/^#/, "").toUpperCase();

/** #RRGGBB -> [hue 0-360, saturation 0-1, value 0-1]. */
function hexToHsv(hex) {
  const n = parseInt(normHex(hex).slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, max ? d / max : 0, max];
}

function hsvToHex(h, s, v) {
  const channel = (n) => {
    const k = (n + h / 60) % 6;
    const x = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(x * 255).toString(16).padStart(2, "0");
  };
  return ("#" + channel(5) + channel(3) + channel(1)).toUpperCase();
}

/** Black or white text on the accent, by relative luminance (WCAG formula). */
function onAccentFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return L > 0.42 ? "#171614" : "#FFFFFF";
}

// --- Pointer settings -------------------------------------------------------

// The settings the firmware stores today, plus the ones the UI shows greyed
// out until the firmware gains them. Only POINTER_WIRE_KEYS are ever sent,
// counted as unsaved, or written to a preset.
// Auto-mouse shares a settings record with the pointer settings on the
// keyboard -- one save, one reset -- but has its own read/write commands, so
// it needs its own slice of the key list.
const AUTO_MOUSE_KEYS = ["autoMouse", "amBack", "amAfter"];
const POINTER_ONLY_KEYS = ["pointerSpeed", "scrollSpeed", "invertX", "invertY", "invertScroll", "angle"];
const POINTER_WIRE_KEYS = [...POINTER_ONLY_KEYS, ...AUTO_MOUSE_KEYS];
const POINTER_DEFAULTS = {
  pointerSpeed: 100, scrollSpeed: 100, invertX: false, invertY: false, invertScroll: false,
  // These have to match ZEN_POINTER_SETTINGS_*_DEFAULT: with nothing connected
  // the page is standing in for a keyboard, and showing auto-mouse as off when
  // the firmware ships it on would be a lie until the moment you plug in.
  angle: 0, inertia: false, glide: 50, autoMouse: true, amAfter: 0, amBack: 500,
};
// Settings versions the connected keyboard speaks.
const POINTER_VERSION_WITH_ROTATION = 2;

// ZMK's own default when a combo has no timeout-ms of its own.
const COMBO_DEFAULT_TIMEOUT_MS = 50;

// --- State ------------------------------------------------------------------

const theme0 = lsGet(LS.theme, {});
const state = {
  tab: "keymap",

  // Keymap. `keymap` is what the keyboard is doing right now (RAM when
  // connected); `saved` is what is in its flash. The difference is what the
  // save bar counts.
  keymap: sampleKeymap(),
  saved: sampleKeymap(),
  layer: 0,
  sel: 13,
  active: false,

  // Key editor working state (role + its arguments).
  ed: { kind: "kp", keyName: "A", hold: "LSHFT", mods: { ctrl: false, shift: false, alt: false, gui: false }, layerArg: 1, opt: "LCLK" },
  cat: "文字",
  search: "",
  advanced: false,

  pointer: { ...POINTER_DEFAULTS },
  savedPointer: { ...POINTER_DEFAULTS },
  pointerVersion: POINTER_VERSION_WITH_ROTATION,
  // Whether the connected keyboard answered GET_AUTO_MOUSE at all. Null means
  // nothing is connected, so the controls behave like the other offline ones.
  autoMouseSupported: null,

  // Either the keyboard's editable slots (comboLive) or what was read out of
  // a config/keymap.keymap file. null means neither: no file is loaded.
  combos: null,
  // Set when the connected firmware has editable combo slots. Firmware older
  // than 2026-11 does not, and then the tab edits the file instead.
  // { slots, maxKeys }.
  comboRuntime: null,
  // { slots, maxSteps } when the firmware has editable macros, else null.
  macroRuntime: null,
  macros: null,
  savedMacros: null,
  macroSel: 0,
  macroBusy: false,
  // "Clear everything" writes straight through to flash, so it asks first --
  // in place, rather than as a dialog, since the list behind it is the thing
  // being described.
  wipeConfirm: null,
  // Set while asking what to do about edits that would otherwise be left
  // behind: { from, to }. Combos and macros each save on their own page, so
  // walking away from one is the moment they can be lost.
  leaveConfirm: null,
  // True while state.combos is the keyboard's own slots rather than a file.
  comboLive: false,
  bleIntro: false, // showing "press the unlock key first" before the chooser
  connectHelp: null, // null | "busy" | "silent" -- see connectHelpKind()
  connectHelpBle: false, // which carrier the failed attempt used
  savedCombos: null,
  // The keymap file the combos came out of: its name, for the UI, and its
  // text, which the browser build writes the edited combos block back into.
  comboFile: "",
  comboSource: "",
  comboSel: null,
  comboError: "",
  comboBusy: false,

  layerNames: lsGet(LS.layerNames, DEFAULT_LAYER_NAMES.slice()),
  renaming: false,

  // Device.
  client: null,
  liveKeymap: false,
  // Why not, in words, for the places that have to say so. Empty whenever
  // liveKeymap is true, or when nothing is connected and the question of
  // which keyboard cannot arise.
  noKeymapReason: "",
  // The key count a connected keyboard reported when it matches no board in
  // KEYBOARDS; null otherwise. Everything indexed by key position is off for
  // the session, because the indexes mean nothing here.
  unknownBoard: null,
  status: null,
  statusInterval: null,
  // The keyboard's Bluetooth profiles, or null when this firmware has none to
  // report (older build, or a split peripheral). Never guessed at locally:
  // which channels are registered is something only the keyboard knows.
  bleProfiles: null,
  btBusy: false,

  // UI chrome.
  themeOpen: false,
  presetsOpen: false,
  presetName: "",
  lastPreset: null,
  tip: false,
  toast: "",
  toastError: false,
  toastOut: false,
  btConfirm: false,
  resetConfirm: false,
  busy: false,
  dark: !!theme0.dark,
  accent: validHex(theme0.accent) ? normHex(theme0.accent) : DEFAULT_ACCENT,
  hexDraft: (validHex(theme0.accent) ? normHex(theme0.accent) : DEFAULT_ACCENT).slice(1),
  hexInvalid: false,
  // Which colour the picker is open for ("accent" or a look-* row), and the
  // hue it is on. The hue is kept separately: a grey has none to read back.
  pick: null,
  pickHue: 0,
  recents: (lsGet(LS.recents, []) || []).filter(validHex).map(normHex).slice(0, 8),

  // おすすめ配色. The mood and the undo stack are for this sitting only -- the
  // colours they produce are saved like any others, but which button was lit
  // when you left is not worth remembering.
  recMood: "any",
  recLast: null,
  recUndo: [],

  // What the user's own keyboard looks like. Cosmetic, this computer only.
  look: { ...DEFAULT_LOOK, ...lsGet(LS.look, {}) },

  // The startup animation. "run" while it plays, "" once it has left.
  splash: "run",
  splashRun: 0,
};

function saveLook() {
  lsSet(LS.look, state.look);
}
function setLook(patch) {
  state.look = { ...state.look, ...patch };
  saveLook();
  render();
}

// Picking a colour cannot go through render(), which replaces #app wholesale:
// the picker panel the pointer is holding would be destroyed on the first step
// of the drag. These two patch, in place, the few things a colour changes --
// the keyboard preview, each row's selected swatch and hex readout, and for the
// theme accent the CSS variables applyTheme() writes on :root.
const LOOK_PICK_KEY = {
  "look-bumper": "bumper",
  "look-ball": "ball",
  "look-cap": "cap",
  "look-brush": "brush",
};

/** Which field of `look` a row edits. The top plate is one row but two
 *  fields: the paint colour, or the acrylic tint. */
function lookKeyFor(row) {
  if (row === "look-plate") return plateOf(state.look).acryl ? "tint" : "plate";
  return LOOK_PICK_KEY[row];
}

/** The name of an acrylic tint, for the readout. A tint the user mixed
 *  themselves has none, so it falls back to the code. */
function tintName(tint) {
  const found = ACRYLS.find(([, v]) => v === tint);
  return found ? found[0] : tint;
}

/** Recolour the keyboard preview without rebuilding it.
 *
 * Rebuilding was the obvious way, but taking the preview out of the document
 * shortens the page for an instant and the browser clamps the scroll offset to
 * the shorter page -- putting the preview back does not undo that, so the page
 * crept upwards on every step of a drag and carried the picker out from under
 * the pointer. Nothing is removed here, so there is nothing to clamp.
 *
 * The case, bumper, plate and ball are all CSS variables on .board, so they
 * cost one attribute each. Only the keycaps are per-element.
 */
function repaintBoardColours() {
  const board = boardLook();
  for (const el of document.querySelectorAll(".board")) {
    el.setAttribute("style", board.style);
  }
  for (const el of document.querySelectorAll('.board .key[data-act="key"]')) {
    const index = Number(el.dataset.a);
    const binding = state.keymap[state.layer].bindings[index];
    // Only ever reached from the colour tab, where no key is selected.
    const look = keyLook(describe(binding), false, index, board.use);
    el.style.background = look.bg;
    el.style.color = look.fg;
    el.style.borderColor = look.bd;
    el.style.borderStyle = look.bs;
    el.style.boxShadow = look.shadow;
    const tag = el.querySelector(".key-tag");
    if (tag) tag.style.color = look.tagFg;
  }
}

function setLookLive(action, hex) {
  const key = lookKeyFor(action);
  if (!key || !validHex(hex)) return;
  state.look = { ...state.look, [key]: normHex(hex) };
  saveLook();

  repaintBoardColours();

  for (const row of document.querySelectorAll(".sw-row[data-row]")) {
    const rowKey = lookKeyFor(row.dataset.row);
    if (!rowKey) continue;
    const acryl = row.hasAttribute("data-acryl");
    // Not normHex: the acrylic row's value can be "NONE", which is a choice,
    // not a colour, and normalising it turned the readout into "#NONE".
    const current = state.look[rowKey];
    const same = (v) => (v || "").toUpperCase() === (current || "").toUpperCase();
    for (const sw of row.querySelectorAll(".sw")) {
      sw.classList.toggle("is-on", same(sw.dataset.a));
    }
    // The swatch standing in for a colour outside the twelve is the one the
    // drag is moving, so it has to follow rather than keep the colour it was
    // rendered with.
    const cur = row.querySelector(".sw-cur");
    if (cur) {
      cur.dataset.a = current;
      cur.style.background = acryl ? acrylSwatch(current) : current;
      cur.style.boxShadow = swatchEdge(current, acryl);
      const mark = cur.querySelector(".sw-mark");
      const lum = acryl ? acrylLum(current) : hexLum(current);
      if (mark) mark.setAttribute("stroke", lum > 0.62 ? "#151B2B" : "#FFFFFF");
      cur.classList.add("is-on");
    }
    const out = row.querySelector(".sw-hex");
    if (out) out.textContent = acryl ? tintName(current) : current;
  }
}

// Colours outside the twelve presets would otherwise be unreachable once you
// moved off them -- the hex readout told you what you had, but nothing let you
// get back to it. Keep the last few, and bound the list so the strip cannot
// grow without end.
const RECENTS_MAX = 8;
const PICK_PRESETS = {
  "look-bumper": BUMPERS, "look-ball": BALLS, "look-cap": CAPS, "look-brush": BRUSHES,
};

function presetsFor(target) {
  if (target === "look-plate") return plateOf(state.look).acryl ? ACRYLS : PLATES;
  return PICK_PRESETS[target];
}

function isPreset(target, hex) {
  const v = normHex(hex);
  const list = presetsFor(target);
  if (list) return list.some(([, c]) => normHex(c) === v);
  return SWATCHES.some((c) => normHex(c) === v);
}

function rememberColour(hex) {
  const v = normHex(hex);
  state.recents = [v, ...state.recents.filter((c) => c !== v)].slice(0, RECENTS_MAX);
  lsSet(LS.recents, state.recents);
}

/** Close the picker, keeping the colour if it was not one of the presets.
    Called from every path that closes it, so a colour is never lost. */
function closePick() {
  if (!state.pick) return;
  const hex = pickTargetHex();
  if (validHex(hex) && !isPreset(state.pick, hex)) rememberColour(hex);
  state.pick = null;
}

/** Which colour the open picker is editing, and its current value. */
function pickTargetHex() {
  if (state.pick === "accent") return state.accent;
  const key = lookKeyFor(state.pick);
  if (!key) return "";
  const value = state.look[key];
  // Untinted acrylic has no colour of its own; open the picker on white, which
  // is where dragging away from "clear" naturally starts.
  return value === "NONE" ? "#FFFFFF" : value;
}

function renderPicker(target, hex) {
  const [, sat, val] = hexToHsv(hex);
  const hue = state.pickHue;
  return `<div class="pick" data-pick-panel="${target}">
      <div class="pick-sv" data-pick-sv style="--hue:${hsvToHex(hue, 1, 1)}">
        <span class="pick-dot" style="left:${sat * 100}%;top:${(1 - val) * 100}%;background:${hex}"></span>
      </div>
      <input class="pick-hue" type="range" min="0" max="360" step="1" value="${Math.round(hue)}" data-pick-hue />
      ${state.recents.length ? `<div class="pick-recent">
        <span class="l">最近使った色</span>
        <span class="r">${state.recents.map((c) => `<button type="button" class="${cls("sw sw-sm", normHex(c) === normHex(hex) && "is-on")}"
          style="background:${c}${swatchEdge(c) ? `;box-shadow:${swatchEdge(c)}` : ""}" title="${esc(c)}"
          ${act("pick-recent", c)}>${swatchMark(hexLum(c), 12)}</button>`).join("")}</span>
      </div>` : ""}
      <div class="pick-foot">
        <span class="pick-chip" style="background:${hex}"></span>
        <span class="pick-val">${esc(hex)}</span>
        <button type="button" class="btn-sm" style="margin-left:auto" ${act("pick-close")}>完了</button>
      </div>
    </div>`;
}

/** Apply a colour from the picker, and move the picker's own marks to match.
    Like the slider drag, this never re-renders: the panel the pointer is
    holding has to survive the drag. */
function applyPick(hex) {
  if (!state.pick) return;
  if (state.pick === "accent") setAccentLive(hex);
  else setLookLive(state.pick, hex);

  const panel = document.querySelector("[data-pick-panel]");
  if (!panel) return;
  const [, sat, val] = hexToHsv(hex);
  const dot = panel.querySelector(".pick-dot");
  dot.style.left = `${sat * 100}%`;
  dot.style.top = `${(1 - val) * 100}%`;
  dot.style.background = hex;
  panel.querySelector(".pick-chip").style.background = hex;
  panel.querySelector(".pick-val").textContent = hex;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Swap part of the page out without the page jumping to the top.
 *
 * Taking an element out shortens the document for an instant; the browser
 * clamps the scroll offset to the shorter page, and putting the content back
 * does not undo that. Clicking a key threw you up to the header every time,
 * which made picking several in a row impossible.
 *
 * This repairs the damage after the fact, which is all a full re-render can
 * do. Where a smaller update will serve -- recolouring the preview, say --
 * changing the existing nodes avoids the problem rather than correcting it.
 */
function keepScroll(mutate) {
  const scrollY = window.scrollY;
  mutate();
  if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
  // Again next frame. WKWebView -- which is what the desktop app runs on, and
  // where this was reported -- can settle the scroll offset after layout
  // rather than during the swap, so the synchronous call above is not always
  // the last word. Only if it actually drifted, so this cannot fight a real
  // scroll, and a user managing one inside a single frame while a render is in
  // flight is not a case worth protecting.
  requestAnimationFrame(() => {
    if (window.scrollY !== scrollY) window.scrollTo(0, scrollY);
  });
}

function svHex(sv, event) {
  const rect = sv.getBoundingClientRect();
  const sat = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  const val = 1 - clamp((event.clientY - rect.top) / rect.height, 0, 1);
  return hsvToHex(state.pickHue, sat, val);
}

function setAccentLive(hex) {
  if (!validHex(hex)) return;
  state.accent = normHex(hex);
  state.hexDraft = state.accent.slice(1);
  state.hexInvalid = false;
  applyTheme();

  for (const sw of document.querySelectorAll(".swatches button")) {
    sw.classList.toggle("is-on", normHex(sw.dataset.a || "") === state.accent);
  }
  const swatch = document.querySelector(".hex-swatch");
  if (swatch) swatch.style.background = state.accent;
  const field = document.querySelector("input[data-hex]");
  if (field && field !== document.activeElement) {
    field.value = state.hexDraft;
    field.classList.remove("is-bad");
  }
  const error = document.querySelector(".hex-error");
  if (error) error.remove();
}

function sampleKeymap() {
  return KB.sample().map((bindings, i) => ({
    name: `layer_${i}`, label: `Layer ${i}`, layerId: i, bindings: bindings.slice(),
  }));
}
const copyKeymap = (km) => km.map((l) => ({ ...l, bindings: l.bindings.slice() }));

// --- Binding language -------------------------------------------------------

function unwrap(name) {
  const mods = [];
  let m;
  while ((m = (name || "").match(/^([LR])([CSAG])\((.+)\)$/))) {
    mods.push(m[2]);
    name = m[3];
  }
  return { mods, name };
}

/** Keycap-sized label for a keycode name: "BSPC" -> "⌫", "N1" -> "1". */
function pretty(name) {
  if (!name) return "";
  if (PRETTY[name]) return PRETTY[name];
  const byValue = PRETTY_BY_VALUE.get(KEYCODE_VALUES[name]);
  if (byValue) return byValue;
  let m = name.match(/^N(\d)$/);
  if (m) return m[1];
  m = name.match(/^KP_NUMBER_(\d)$/) || name.match(/^KP_N(\d)$/);
  if (m) return m[1];
  if (name.startsWith("KP_")) return name.slice(3);
  if (name.startsWith("K_")) return name.slice(2).replace(/_/g, " ");
  return name;
}

/** Spoken name, for tooltips and sentences. */
function friendly(name) {
  if (FRIENDLY[name]) return FRIENDLY[name];
  const byValue = FRIENDLY_BY_VALUE.get(KEYCODE_VALUES[name]);
  if (byValue) return byValue;
  const p = pretty(name);
  if (/^KP_/.test(name)) return "テンキーの " + p;
  return p;
}

/** Breaks a binding into what the keycap shows: {tag, main, style}. */
function describe(binding) {
  const b = (binding || "").trim();
  if (b === "&trans" || b === "") return { tag: "", main: "▽", style: "trans" };
  if (b === "&none") return { tag: "", main: "—", style: "none" };
  const parts = b.replace(/^&/, "").split(/\s+/);
  const beh = parts[0];
  const rest = parts.slice(1);
  if (beh === "kp") {
    const u = unwrap(rest.join(" "));
    return { tag: u.mods.map((c) => MOD_SYM[c]).join("+"), main: pretty(u.name), style: "key" };
  }
  if (beh === "zen_macro") {
    return { tag: "マクロ", main: String(Number(rest[0]) + 1), style: "special" };
  }
  if (beh === "zen_unlock") return { tag: "BT", main: "接続", style: "special" };
  if (beh === "mt") return { tag: "長押し" + (HOLD_NAME[rest[0]] || pretty(rest[0])), main: pretty(rest[1]), style: "special" };
  if (beh === "lt") return { tag: "長押しL" + rest[0], main: pretty(rest[1]), style: "special" };
  if (LAYER_MODE[beh]) return { tag: LAYER_MODE[beh].tag, main: "L" + rest[0], style: "special" };
  if (beh === "mkp") return { tag: "マウス", main: MOUSE_SHORT[rest[0]] || rest[0], style: "special" };
  if (beh === "bt") {
    if (rest[0] === "BT_SEL") return { tag: "接続先", main: String(Number(rest[1]) + 1), style: "special" };
    const map = { BT_NXT: "次へ", BT_PRV: "前へ", BT_CLR: "解除", BT_CLR_ALL: "全解除", BT_DISC: "切断" };
    return { tag: "BT", main: map[rest[0]] || rest[0].replace("BT_", ""), style: "special" };
  }
  if (beh === "out") return { tag: "出力", main: { OUT_USB: "USB", OUT_BLE: "BT", OUT_TOG: "切替" }[rest[0]] || rest[0], style: "special" };
  return { tag: beh.toUpperCase(), main: rest.join(" "), style: "special" };
}

/** One plain-Japanese sentence describing what pressing the key does. */
function sentence(binding) {
  const b = (binding || "").trim();
  if (b === "&trans" || b === "") return "下のレイヤーと同じ動きをします";
  if (b === "&none") return "押しても何も起きません";
  const parts = b.replace(/^&/, "").split(/\s+/);
  const beh = parts[0];
  const rest = parts.slice(1);
  if (beh === "kp") {
    const u = unwrap(rest.join(" "));
    const names = u.mods.map((c) => MOD_WORD[c]);
    names.push(friendly(u.name));
    return u.mods.length ? `「${names.join(" + ")}」を押したことになります` : `「${friendly(u.name)}」を入力します`;
  }
  if (beh === "mt") return `長く押すと「${HOLD_NAME[rest[0]] || rest[0]}」、短く押すと「${friendly(rest[1])}」になります`;
  if (beh === "lt") return `長く押している間だけレイヤー ${rest[0]}、短く押すと「${friendly(rest[1])}」になります`;
  if (beh === "mo") return `押している間だけ、レイヤー ${rest[0]} になります`;
  if (beh === "tog") return `押すたびに、レイヤー ${rest[0]} のオン/オフを切り替えます`;
  if (beh === "to") return `レイヤー ${rest[0]} に移ります`;
  if (beh === "sl") return `次の1キーだけ、レイヤー ${rest[0]} になります`;
  if (beh === "mkp") return `マウスの「${MOUSE[rest[0]] || rest[0]}」になります`;
  if (beh === "bt") {
    if (rest[0] === "BT_SEL") return `Bluetoothの接続先 ${Number(rest[1]) + 1} に切り替えます`;
    return {
      BT_NXT: "Bluetoothの次の接続先に切り替えます", BT_PRV: "Bluetoothの前の接続先に切り替えます",
      BT_CLR: "今のBluetooth接続先の登録を消します", BT_CLR_ALL: "すべてのBluetooth接続先の登録を消します",
      BT_DISC: "今のBluetooth接続を切ります",
    }[rest[0]] || rest.join(" ");
  }
  if (beh === "zen_macro") {
    return `マクロ ${Number(rest[0]) + 1} を実行します`;
  }
  if (beh === "zen_unlock") {
    return "Bluetoothでこのキーボードの設定を変えられるようにします";
  }
  if (beh === "out") {
    return {
      OUT_USB: "キー入力の送り先をUSBにします", OUT_BLE: "キー入力の送り先をBluetoothにします",
      OUT_TOG: "押すたびにUSBとBluetoothを切り替えます",
    }[rest[0]] || rest.join(" ");
  }
  return b;
}

/** Current binding -> editor state (which role card is lit, and its arguments). */
function parseInto(binding) {
  const parts = (binding || "&trans").replace(/^&/, "").split(/\s+/);
  const beh = parts[0];
  const ed = {
    kind: beh, keyName: "A", hold: "LSHFT", layerArg: 0, opt: "LCLK", macroSlot: 0,
    mods: { ctrl: false, shift: false, alt: false, gui: false },
  };
  if (beh === "kp") {
    const u = unwrap(parts.slice(1).join(" "));
    u.mods.forEach((c) => { ed.mods[{ C: "ctrl", S: "shift", A: "alt", G: "gui" }[c]] = true; });
    ed.keyName = u.name || "A";
  } else if (beh === "mt") {
    ed.hold = parts[1] || "LSHFT";
    ed.keyName = parts[2] || "A";
  } else if (beh === "lt") {
    ed.layerArg = Number(parts[1]) || 0;
    ed.keyName = parts[2] || "A";
  } else if (LAYER_MODE[beh]) {
    ed.layerArg = Number(parts[1]) || 0;
  } else if (beh === "zen_macro") {
    ed.macroSlot = Number(parts[1]) || 0;
  } else if (["mkp", "bt", "out"].includes(beh)) {
    ed.opt = parts.slice(1).join(" ");
  }
  return ed;
}

/** Editor state -> binding string. */
function composeBinding() {
  const e = state.ed;
  if (e.kind === "trans") return "&trans";
  if (e.kind === "none") return "&none";
  if (LAYER_MODE[e.kind]) return `&${e.kind} ${e.layerArg}`;
  if (e.kind === "mkp") return `&mkp ${e.opt}`;
  if (e.kind === "bt") return `&bt ${e.opt}`;
  if (e.kind === "out") return `&out ${e.opt}`;
  if (e.kind === "zen_macro") return `&zen_macro ${e.macroSlot ?? 0}`;
  if (e.kind === "zen_unlock") return "&zen_unlock";
  if (e.kind === "mt") return `&mt ${e.hold} ${e.keyName}`;
  if (e.kind === "lt") return `&lt ${e.layerArg} ${e.keyName}`;
  let name = e.keyName;
  [["ctrl", "LC"], ["shift", "LS"], ["alt", "LA"], ["gui", "LG"]].forEach(([id, w]) => {
    if (e.mods[id]) name = `${w}(${name})`;
  });
  return `&kp ${name}`;
}

// --- Device -----------------------------------------------------------------

// The notch takes itself away again after a few seconds, so a success message
// does not sit there until the next one replaces it. An error stays: it is
// the only record of what went wrong, and reading it is the point.
let toastHideTimer = null;
let toastOutTimer = null;
/** Which "it still will not connect" card to leave on screen, if any.
 * "busy" when the port would not open, "silent" when the keyboard did not
 * answer. The other failures tell you what to do in one line and need none. */
function connectHelpKind(error) {
  if (error instanceof DeviceNotAnsweringError) return "silent";
  const name = error?.name ?? "";
  const text = String(error?.message ?? "");
  if (name === "NetworkError" || /failed to open serial port/i.test(text)) return "busy";
  return null;
}

/** What to say when the keyboard refused.
 *
 * Only one refusal is the person's to fix, and the fix is not on this screen:
 * over Bluetooth the keyboard will not change anything until someone presses
 * the unlock key on it. Saying so beats repeating the wire-level wording,
 * which names a status nobody has heard of. */
function deviceErrorMessage(error) {
  const text = String(error?.message ?? error);
  if (/\blocked\b/i.test(text)) {
    return "キーボードの接続キーを押してから、もう一度保存してください";
  }
  return text;
}

/** One analytics event, or nothing at all.
 *
 * index.html only turns gtag on for the published host, so this is a no-op
 * during local development and in the desktop build -- callers do not have to
 * guard, and a missing gtag can never throw into the middle of a save.
 *
 * What goes in `params` is deliberately dull: a tab name, a success flag, a
 * capability the firmware does or does not have. Never a keycode, a layer
 * name, a BLE profile name or anything from the keymap. Usage is the
 * question; what someone typed is not. */
function track(name, params) {
  if (!window.__GA_ON || typeof window.gtag !== "function") return;
  try {
    window.gtag("event", name, params || {});
  } catch (error) {
    console.warn("analytics event dropped:", error);
  }
}

/** The analytics bucket for a failed connect. Coarser than the on-screen
 * message on purpose, and it keeps a dismissed picker apart from a real
 * failure: someone who opened the page with no ZEN to plug in is a different
 * story from someone whose ZEN would not answer. */
function connectFailReason(error) {
  if (error instanceof DeviceNotAnsweringError) return "no_answer";
  const name = error?.name ?? "";
  const text = String(error?.message ?? "");
  if (name === "NotFoundError" || /no port selected/i.test(text)) return "cancelled";
  if (name === "NetworkError" || /failed to open serial port/i.test(text)) return "port_busy";
  if (name === "InvalidStateError" || /already open/i.test(text)) return "already_open";
  if (name === "SecurityError") return "blocked";
  return "other";
}

function toast(message, isError) {
  state.toast = message;
  state.toastError = !!isError;
  state.toastOut = false;
  clearTimeout(toastHideTimer);
  clearTimeout(toastOutTimer);
  if (!message || isError) return;
  toastOutTimer = setTimeout(() => { state.toastOut = true; render(); }, 3000);
  toastHideTimer = setTimeout(() => { state.toast = ""; state.toastOut = false; render(); }, 3300);
}

/** What to put on screen when connecting fails.
 *
 * Web Serial speaks DOMException, and the browser's own text reaches the user
 * as English with a "Failed to execute 'open' on 'SerialPort'" prefix in front
 * of it. Match on the name where there is one and on the text where there is
 * not -- the raw error still goes to the console for us. */
function connectErrorMessage(error, ble) {
  if (error instanceof DeviceNotAnsweringError) {
    return "ZEN から応答がありません。ケーブルを挿し直して、もう一度お試しください";
  }

  const name = error?.name ?? "";
  const text = String(error?.message ?? "");

  // The picker was dismissed, or nothing was picked. Not a fault.
  //
  // Over Bluetooth there is a third reason, and it is the common one: the
  // keyboard was not in the list at all, because a keyboard in use does not
  // advertise and so cannot be scanned. The unlock key starts a short
  // advertising window, which is what puts it in the list.
  if (name === "NotFoundError" || /no port selected/i.test(text)) {
    return ble
      ? "ZEN が一覧にありませんでした。キーボードの接続キーを押してから、もう一度お試しください"
      : "キーボードが選ばれませんでした。もう一度「キーボードをつなぐ」を押してください";
  }
  // The port would not open. Another tab holding it is by far the most common
  // reason -- that is the one the two-tab test produces, not InvalidStateError
  // below -- but an app outside the browser, or a keyboard that has gone away,
  // land here too, so the wording suggests rather than asserts.
  if (name === "NetworkError" || /failed to open serial port/i.test(text)) {
    return "ZEN と接続できませんでした。他のタブやアプリで ZEN を開いていないか、ご確認ください";
  }
  // Chrome on macOS lists a merely-paired keyboard in the chooser, taking
  // the name from the OS pairing record, and then refuses to open GATT to
  // that entry. Picking one looks like picking the right keyboard, so say
  // what actually has to happen rather than blaming the pick.
  if (/unsupported device/i.test(text)) {
    return "キーボードの接続キーを押してから、もう一度お試しください";
  }
  // Web Bluetooth's wording for a device another tab is already holding.
  if (/already in progress|GATT operation|connection attempt failed/i.test(text)) {
    return "ZEN と接続できませんでした。他のタブやアプリで ZEN を開いていないか、ご確認ください";
  }
  // This page already holds it. Reloading is the way out, not closing tabs.
  if (name === "InvalidStateError" || /already open/i.test(text)) {
    return "ZEN とはすでに接続されています。ページを再読み込みしてください";
  }
  if (name === "SecurityError") {
    return "ZEN との接続がブラウザに止められました。ページを再読み込みしてください";
  }

  return `接続できませんでした: ${text}`;
}

/** @p kind is "ble" for the wireless carrier, anything else for the cable.
 *  The cable stays the default: it needs no pairing and answers faster. */
async function connect(kind) {
  const ble = kind === "ble";

  if (ble && !WebBluetoothTransport.supported()) {
    toast("このブラウザはWeb Bluetoothに対応していません（Chrome / Edge をお使いください）", true);
    render();
    return;
  }
  if (!ble && !activeTransportClass()) {
    toast("このブラウザはWeb Serialに対応していません（Chrome / Edge をお使いください）", true);
    render();
    return;
  }
  state.busy = true;
  render();
  try {
    state.client = await ZenConfigClient.requestAndOpen(ble ? WebBluetoothTransport : undefined);
    state.transportKind = ble ? "ble" : "usb";

    // Facts about the keyboard that just left, if connect() was reached
    // without a disconnect in between. Everything below either sets them or
    // relies on them being clear.
    state.unknownBoard = null;
    state.noKeymapReason = "";

    // A split peripheral answers GET_KEYMAP_META with "not supported" — it
    // genuinely has no local keymap. That is not a connection failure:
    // pointer settings and status still work, which is exactly what you want
    // when the halves are not talking to each other.
    try {
      const meta = await state.client.getKeymapMeta();
      // Which board this is. The key count is the only thing that says so
      // which the owner cannot change -- the keyboard's name is theirs to
      // rename, and older firmware does not report a model at all.
      const id = keyboardForCount(meta.keyPositionCount);
      if (id) {
        setKeyboard(id);
        await readKeymap();
        state.liveKeymap = true;
        state.noKeymapReason = "";
      } else {
        // Every key index in this app is an index into POS, and POS belongs to
        // a board this is not. Reading would lay someone else's layout over
        // the drawing; writing would send the owner's change to whichever key
        // happens to share an index. The pointer, Bluetooth and status tabs
        // are position-free, so the rest of the session is still worth having.
        console.warn(`unknown board: ${meta.keyPositionCount} key positions`);
        state.liveKeymap = false;
        state.unknownBoard = meta.keyPositionCount;
        state.noKeymapReason =
          `このキーボード（${meta.keyPositionCount} キー）にはまだ対応していないため、キー配置は編集できません`;
      }
      state.layer = 0;
      state.active = false;
    } catch (error) {
      // "Not supported" is an answer; silence is not. Only the first means
      // this really is a half without a keymap.
      if (error instanceof DeviceNotAnsweringError) throw error;
      console.warn("no keymap on this device, continuing without one:", error);
      state.liveKeymap = false;
      state.noKeymapReason = "この個体はキーマップを持たないため編集できません（左手側）";
      state.active = false;
    }

    const pointer = await state.client.getPointerSettings();
    state.pointerVersion = pointer.version;
    state.pointer = { ...POINTER_DEFAULTS, ...fromDeviceSettings(pointer) };

    try {
      Object.assign(state.pointer, fromAutoMouseSettings(await state.client.getAutoMouse()));
      state.autoMouseSupported = true;
    } catch (_error) {
      state.autoMouseSupported = false;
    }

    state.savedPointer = { ...state.pointer };

    try {
      state.status = await state.client.getStatus();
    } catch (_error) {
      state.status = null; // older firmware without GET_STATUS — non-fatal
    }
    // Shipping firmware has no editable combos and answers "unknown command",
    // which leaves comboRuntime null and the combo tab on the keymap file.
    // A board we cannot draw is left there too: a combo is a list of key
    // positions, picked by clicking the drawing, so it is the keymap problem
    // again in a second place.
    try {
      state.comboRuntime = state.unknownBoard ? null : await state.client.getComboMeta();
    } catch (_error) {
      state.comboRuntime = null;
    }
    if (state.comboRuntime) {
      await loadCombosFromDevice();
    }

    try {
      state.macroRuntime = await state.client.getMacroMeta();
    } catch (_error) {
      state.macroRuntime = null;
    }
    if (state.macroRuntime) {
      await loadMacrosFromDevice();
    }

    await refreshBleProfiles();
    startStatusPolling();

    // One event per connect, carrying the shape of the firmware that
    // answered. Whether combos and macros are editable is the part worth
    // counting -- it decides whether a build with them turned on is worth
    // shipping -- and folding it in here keeps the denominator honest. A
    // separate "feature missing" event would have no "feature present" to
    // measure itself against.
    track("connect_success", {
      transport: ble ? "ble" : "usb",
      keymap: state.liveKeymap ? "yes" : "no",
      // The only way an unsupported board ever gets reported: nobody files a
      // bug for a keyboard the app has never claimed to support.
      board: state.unknownBoard ? `unknown-${state.unknownBoard}` : KB.id,
      combo: state.comboRuntime ? "runtime" : "file",
      macro: state.macroRuntime ? "runtime" : "none",
      role: state.status?.role ?? "unknown",
    });

    state.connectHelp = null;
    state.connectHelpBle = false;
    state.bleIntro = false;
    toast(state.liveKeymap
      ? "キーボードから今の設定を読み込みました"
      : `接続しました。${state.noKeymapReason}`, !state.liveKeymap);
  } catch (error) {
    console.error(error);
    // The port is open even though the handshake failed. Left that way it
    // cannot be opened again, so the next attempt fails for a second,
    // unrelated reason and the message gets further from the truth.
    try {
      await state.client?.close();
    } catch (closeError) {
      console.warn("could not close the port after a failed connect:", closeError);
    }
    state.client = null;
    state.connectHelp = connectHelpKind(error);
    state.connectHelpBle = ble;
    track("connect_fail", { reason: connectFailReason(error), transport: ble ? "ble" : "usb" });
    toast(connectErrorMessage(error, ble), true);
  }
  state.busy = false;
  render();
}

/** The firmware-backed subset of a pointer-settings object, in app field
 * names. Keys the source does not have are left out, so a preset saved before
 * a field existed does not overwrite that field with undefined. */
function pickWire(settings) {
  const out = {};
  for (const k of POINTER_WIRE_KEYS) {
    if (settings[k] !== undefined) out[k] = settings[k];
  }
  return out;
}

/** App field names -> the shape protocol.js puts on the wire. */
function toDeviceSettings() {
  const p = state.pointer;
  return {
    version: state.pointerVersion,
    pointerSpeed: p.pointerSpeed,
    scrollSpeed: p.scrollSpeed,
    invertX: p.invertX,
    invertY: p.invertY,
    invertScroll: p.invertScroll,
    rotationDegrees: p.angle,
  };
}

/** What the keyboard reported -> app field names. */
function fromDeviceSettings(settings) {
  return {
    pointerSpeed: settings.pointerSpeed,
    scrollSpeed: settings.scrollSpeed,
    invertX: settings.invertX,
    invertY: settings.invertY,
    invertScroll: settings.invertScroll,
    angle: settings.rotationDegrees ?? 0,
  };
}

/** App field names -> the shape protocol.js puts on the wire for auto-mouse. */
function toAutoMouseSettings() {
  return {
    version: state.pointerVersion,
    enabled: state.pointer.autoMouse,
    timeoutMs: state.pointer.amBack,
    idleMs: state.pointer.amAfter,
  };
}

function fromAutoMouseSettings(settings) {
  return {
    autoMouse: settings.enabled,
    amBack: settings.timeoutMs,
    amAfter: settings.idleMs,
  };
}

/** Can auto-mouse be set right now? Firmware predating it answers "unknown
 * command"; with nothing connected the controls stay live like the rest. */
function autoMouseSupported() {
  return !state.client || state.autoMouseSupported === true;
}

/** Can the trackball angle be set right now? Older firmware has no such
 * setting; with nothing connected there is nothing to say otherwise, so the
 * control stays live and behaves like the rest of the offline settings. */
function angleSupported() {
  return !state.client || state.pointerVersion >= POINTER_VERSION_WITH_ROTATION;
}

async function readKeymap() {
  const meta = await state.client.getKeymapMeta();
  const layers = [];
  for (const layerId of meta.layerIds) {
    const bindings = await state.client.getLayer(layerId, meta.keyPositionCount);
    layers.push({
      name: `layer_${layerId}`,
      label: `Layer ${layerId}`,
      layerId,
      bindings: bindings.map((b) => decodeBinding(b.name, b.param1, b.param2)),
    });
  }
  state.keymap = layers;
  state.saved = copyKeymap(layers);
  if (state.layer >= layers.length) state.layer = 0;
  if (state.layerNames.length < layers.length) {
    state.layerNames = state.layerNames.concat(Array(layers.length - state.layerNames.length).fill(""));
  }
}

async function disconnect() {
  stopStatusPolling();
  try {
    await state.client?.close();
  } catch (error) {
    console.error(error);
  }
  state.client = null;
  state.transportKind = null;
  state.liveKeymap = false;
  state.noKeymapReason = "";
  state.unknownBoard = null;
  state.status = null;
  state.bleProfiles = null;
  state.keymap = sampleKeymap();
  state.saved = sampleKeymap();
  state.pointer = { ...POINTER_DEFAULTS };
  state.savedPointer = { ...POINTER_DEFAULTS };
  state.pointerVersion = POINTER_VERSION_WITH_ROTATION;
  state.autoMouseSupported = null;
  if (state.comboLive) {
    // These were the keyboard's, not a file's. Leaving them on screen after
    // the cable is out would invite editing something nothing can receive.
    state.combos = null;
    state.savedCombos = null;
    state.comboSel = null;
    state.comboFile = "";
    state.comboLive = false;
  }
  state.comboRuntime = null;
  state.macroRuntime = null;
  state.macros = null;
  state.savedMacros = null;
  if (state.tab === "macro") state.tab = "combo";
  state.layer = 0;
  state.active = false;
  toast("キーボードとの接続を切りました");
  render();
}

function stopStatusPolling() {
  if (state.statusInterval) {
    clearInterval(state.statusInterval);
    state.statusInterval = null;
  }
}

function startStatusPolling() {
  stopStatusPolling();
  state.statusInterval = setInterval(async () => {
    if (!state.client) return stopStatusPolling();
    if (state.busy) return;
    try {
      state.status = await state.client.getStatus();
      if (state.bleProfiles) state.bleProfiles = await state.client.getBleProfiles();
      render();
    } catch (_error) {
      // Transient read failure — keep showing the last known status.
    }
  }, 20000);
}

/** Write one binding: to the keyboard's RAM when connected, else in-page. */
async function writeBinding(bindingString) {
  const layer = state.keymap[state.layer];
  const index = state.sel;
  const trimmed = (bindingString || "").trim() || "&trans";

  if (state.client && !state.liveKeymap) {
    toast(state.noKeymapReason, true);
    render();
    return;
  }

  if (state.client && state.liveKeymap) {
    const encoded = encodeBinding(trimmed);
    if (!encoded) {
      toast(`この設定はまだキーボードへの書き込みに対応していません: ${trimmed}`, true);
      render();
      return;
    }
    try {
      await state.client.setBinding(layer.layerId, index, encoded.name, encoded.param1, encoded.param2);
      layer.bindings[index] = decodeBinding(encoded.name, encoded.param1, encoded.param2);
    } catch (error) {
      toast(deviceErrorMessage(error), true);
      render();
      return;
    }
  } else {
    layer.bindings[index] = trimmed;
  }
  render();
}

/** Change pointer settings: pushed to the keyboard immediately when connected.
 * Only the half of the record the change actually touches is sent. */
async function writePointer(patch) {
  Object.assign(state.pointer, patch);
  if (state.client) {
    const touchesAutoMouse = Object.keys(patch).some((k) => AUTO_MOUSE_KEYS.includes(k));
    try {
      if (touchesAutoMouse) await state.client.setAutoMouse(toAutoMouseSettings());
      else await state.client.setPointerSettings(toDeviceSettings());
    } catch (error) {
      toast(deviceErrorMessage(error), true);
    }
  }
  render();
}

/** Push the whole of state.pointer, for the paths that replace all of it at
 * once (discarding, loading a preset) rather than nudging one field. */
async function pushAllSettings() {
  if (!state.client) return;
  await state.client.setPointerSettings(toDeviceSettings());
  if (state.autoMouseSupported) await state.client.setAutoMouse(toAutoMouseSettings());
}

/** Re-read the profile table. A firmware that does not have the command
 * answers "unknown command"; a peripheral answers "not supported". Either way
 * the tab falls back to explaining that rather than showing invented rows. */
async function refreshBleProfiles() {
  if (!state.client) {
    state.bleProfiles = null;
    return;
  }
  try {
    state.bleProfiles = await state.client.getBleProfiles();
  } catch (_error) {
    state.bleProfiles = null;
  }
}

/** Bluetooth actions take effect on the keyboard the moment they are clicked
 * -- they are not part of what the save bar tracks -- so they are serialised
 * behind a busy flag rather than letting a second click race the first. */
async function bleAction(action, index) {
  if (!state.client || state.btBusy) return;
  state.btBusy = true;
  render();
  try {
    state.bleProfiles = await state.client.bleAction(action, index);
    state.status = await state.client.getStatus();
  } catch (error) {
    toast(deviceErrorMessage(error), true);
    await refreshBleProfiles();
  }
  state.btBusy = false;
  render();
}

function keyChangeCount() {
  let n = 0;
  state.keymap.forEach((l, li) => {
    const saved = state.saved[li];
    if (!saved) return;
    l.bindings.forEach((b, i) => { if (b !== saved.bindings[i]) n++; });
  });
  return n;
}
function pointerChangeCount() {
  return POINTER_WIRE_KEYS.filter((k) => state.pointer[k] !== state.savedPointer[k]).length;
}

async function saveToKeyboard() {
  if (!state.client) return;
  state.busy = true;
  render();
  try {
    const what = [];
    if (state.liveKeymap && keyChangeCount() > 0) {
      await state.client.saveKeymap();
      state.saved = copyKeymap(state.keymap);
      what.push("keymap");
    }
    if (pointerChangeCount() > 0) {
      await state.client.savePointerSettings();
      state.savedPointer = { ...state.pointer };
      what.push("pointer");
    }
    toast("キーボードに保存しました");
    track("save_success", { what: what.join("+") || "nothing" });
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }

  // Saving is the moment the lock state matters and the moment it is most
  // likely to have just changed -- someone presses the unlock key precisely
  // because a save was refused. The 20s poll would otherwise leave the
  // warning up after they had already dealt with it.
  if (state.client) {
    try {
      state.status = await state.client.getStatus();
    } catch (_error) {
      // Keep the last known status; the poll will catch up.
    }
  }

  state.busy = false;
  render();
}

async function discardChanges() {
  state.busy = true;
  render();
  try {
    if (state.client) {
      if (state.liveKeymap && keyChangeCount() > 0) {
        await state.client.discardKeymap();
        await readKeymap();
      }
      if (pointerChangeCount() > 0) {
        state.pointer = { ...state.pointer, ...pickWire(state.savedPointer) };
        await pushAllSettings();
      }
      toast("キーボードに保存されている設定に戻しました");
    } else {
      state.keymap = copyKeymap(state.saved);
      state.pointer = { ...state.savedPointer };
      toast("変更を取り消しました");
    }
    state.ed = parseInto(state.keymap[state.layer].bindings[state.sel]);
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.busy = false;
  render();
}

/** Throw away everything the keyboard has stored, so it comes back on the
 *  keymap and pointer settings built into its firmware.
 *
 *  This is the way *out* of the Configurator. The settings-reset UF2 does the
 *  same job, but it takes the Bluetooth pairings with it and means flashing
 *  twice -- a heavy price for "I want my old keymap back". Pairings are left
 *  alone here; the stock keymap has a combo for clearing those.
 */
async function resetKeyboard() {
  state.resetConfirm = false;
  if (!state.client) {
    render();
    return;
  }
  state.busy = true;
  render();
  try {
    try {
      await state.client.resetKeymap();
    } catch (error) {
      // Firmware older than this command answers "unknown command". Say what
      // to do about it, rather than showing the wire-level complaint.
      if (/unknown command|not supported/.test(error.message)) {
        toast("このキーボードのファームウェアは、この操作に対応していません。新しいファームウェアを書き込んでください", true);
        state.busy = false;
        render();
        return;
      }
      throw error;
    }
    // readKeymap() puts state.saved back as well, so the "unsaved changes"
    // counts settle on their own.
    if (state.liveKeymap) await readKeymap();

    const fresh = await state.client.resetPointerSettings();
    state.pointer = { ...state.pointer, ...fromDeviceSettings(fresh) };
    if (state.autoMouseSupported) {
      Object.assign(state.pointer, fromAutoMouseSettings(await state.client.getAutoMouse()));
    }
    state.savedPointer = { ...state.pointer };

    // The button says "back to factory", so it has to cover the editable
    // slots too. Someone resetting before handing the keyboard on, or before
    // going back to older firmware, does not expect their combos to survive.
    // The per-tab "全て消す" stays as the partial version.
    if (state.comboRuntime) {
      await state.client.resetCombos();
      await loadCombosFromDevice();
    }
    if (state.macroRuntime) {
      await state.client.resetMacros();
      await loadMacrosFromDevice();
    }

    state.active = false;
    toast("キーボードを出荷時の設定に戻しました");
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.busy = false;
  render();
}

async function resetPointer() {
  if (state.client) {
    state.busy = true;
    render();
    try {
      const fresh = await state.client.resetPointerSettings();
      state.pointer = { ...state.pointer, ...fromDeviceSettings(fresh) };
      /* RESET_POINTER clears the whole record, auto-mouse included, so read
       * back what the keyboard now holds rather than assuming. */
      if (state.autoMouseSupported) {
        Object.assign(state.pointer, fromAutoMouseSettings(await state.client.getAutoMouse()));
      }
      toast("マウス操作をはじめの設定に戻しました");
    } catch (error) {
      toast(deviceErrorMessage(error), true);
    }
    state.busy = false;
  } else {
    state.pointer = { ...state.pointer, ...pickWire(POINTER_DEFAULTS) };
  }
  render();
}

// --- Combos: the keymap file ------------------------------------------------
//
// ZMK compiles combos into a const table from devicetree, so there is nothing
// to send over the wire -- the app edits config/keymap.keymap and the firmware
// is rebuilt from it. That means this is the one tab where the three-stage
// save bar does not apply, and the one place the app writes to a file someone
// also edits by hand.

/** The desktop shell can write config/keymap.keymap back where it found it.
 *  A browser tab cannot, so there the file arrives through a file input and
 *  leaves again as a download, for the user to commit themselves.
 *
 *  Everything either side of that -- parsing, the editor, writing the combos
 *  block back into the text -- is the same code. keymap-combos.js was written
 *  without DOM or Tauri so that it could be. */
function canWriteKeymapInPlace() {
  return typeof window !== "undefined" && typeof window.__TAURI__?.core?.invoke === "function";
}

const keymapPath = () => lsGet(LS.keymapPath, null);

/** The keymap file as text, however this build gets hold of one.
 *  Resolves to null when the user cancels. */
function readKeymapFile({ pick = false } = {}) {
  if (canWriteKeymapInPlace()) {
    return (async () => {
      const path = pick ? await pickKeymapFile() : keymapPath();
      if (!path) return null;
      return { text: await window.__TAURI__.core.invoke("read_keymap", { path }), label: path };
    })();
  }

  // A browser only ever gets a file by being handed one, so `pick` has no
  // meaning here: there is nothing remembered to go back to.
  return new Promise((resolve, reject) => {
    const input = document.getElementById("keymap-file");
    input.onchange = async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return resolve(null);
      try {
        resolve({ text: await file.text(), label: file.name });
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}

async function pickKeymapFile() {
  const { open } = window.__TAURI__.dialog;
  const chosen = await open({
    title: "keymap.keymap を選んでください",
    multiple: false,
    directory: false,
    filters: [{ name: "ZMK keymap", extensions: ["keymap"] }],
  });
  if (!chosen) return null;
  const path = typeof chosen === "string" ? chosen : chosen.path;
  lsSet(LS.keymapPath, path);
  return path;
}

/** Attaches a uid to each parsed combo so selection survives edits and
 * reordering -- the file itself has no stable id. */
let comboUid = 0;
function withUids(combos) {
  return combos.map((c) => ({ ...c, uid: ++comboUid, keyPositions: c.keyPositions.slice() }));
}
const copyCombos = (combos) => combos.map((c) => ({ ...c, keyPositions: c.keyPositions.slice() }));

async function loadCombos({ pick = false } = {}) {
  state.comboBusy = true;
  state.comboError = "";
  render();
  try {
    const file = await readKeymapFile({ pick });
    if (!file) {
      state.comboBusy = false;
      render();
      return;
    }
    const parsed = parseCombos(file.text);
    state.combos = withUids(parsed.combos);
    state.savedCombos = copyCombos(state.combos);
    state.comboSel = null;
    state.comboFile = file.label;
    // Kept so the browser build has something to write the combos block back
    // into. The desktop build re-reads instead, and overwrites this.
    state.comboSource = file.text;
  } catch (error) {
    state.comboError = String(error.message ?? error);
    state.combos = null;
  }
  state.comboBusy = false;
  render();
}

async function saveCombos() {
  if (!state.combos) return;
  if (state.comboLive) return saveCombosToDevice();
  state.comboBusy = true;
  render();
  try {
    let source = state.comboSource;
    if (canWriteKeymapInPlace()) {
      // Re-read rather than trusting what we loaded: the file may well have
      // been edited by hand since, and only the combos block is ours.
      source = await window.__TAURI__.core.invoke("read_keymap", { path: keymapPath() });
    }
    const contents = writeCombos(source, state.combos);

    if (canWriteKeymapInPlace()) {
      await window.__TAURI__.core.invoke("write_keymap", { path: keymapPath(), contents });
      toast("keymap.keymap に書き出しました。ビルドして書き込むと反映されます");
    } else {
      downloadText(contents, "keymap.keymap");
      toast("keymap.keymap をダウンロードしました。GitHub の config/ に置き換えてください");
    }
    state.comboSource = contents;
    state.savedCombos = copyCombos(state.combos);
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.comboBusy = false;
  render();
}


// --- Combos: the keyboard's own slots ---------------------------------------
//
// Firmware built with CONFIG_ZEN_RUNTIME_COMBO keeps a handful of combo slots
// it can rewrite while running, so a combo no longer needs a rebuild. The
// editor above does not care where a combo came from: everything here only
// swaps what loads and what saves.
//
// The combos compiled into the keymap stay read-only and are not in these
// slots, so they do not appear in this mode. That is deliberate -- the one
// ZEN ships is the Bluetooth-clear combo, and offering to edit something the
// keyboard would ignore is worse than leaving it out.

async function loadCombosFromDevice() {
  const meta = state.comboRuntime;
  if (!state.client || !meta) return;

  state.comboBusy = true;
  state.comboError = "";
  render();
  try {
    const combos = [];
    for (let slot = 0; slot < meta.slots; slot++) {
      const read = await state.client.getCombo(slot);
      if (read.keyPositions.length === 0) continue;
      combos.push({
        uid: ++comboUid,
        name: null,
        keyPositions: read.keyPositions,
        bindings: read.binding ?? "&none",
        layers: read.layers,
        timeoutMs: read.timeoutMs,
        extra: [],
      });
    }
    state.combos = combos;
    state.savedCombos = copyCombos(combos);
    state.comboSel = null;
    state.comboLive = true;
    state.comboFile = "";
    state.comboSource = "";
  } catch (error) {
    state.comboError = String(error.message ?? error);
    state.combos = null;
    state.comboLive = false;
  }
  state.comboBusy = false;
  render();
}

/** Writes every slot, then asks the keyboard to keep them.
 *
 *  Slots are assigned by position in the list, and the ones past the end are
 *  emptied -- so a deleted combo actually leaves the keyboard rather than
 *  lingering in a slot nothing on screen refers to. */
async function saveCombosToDevice() {
  const meta = state.comboRuntime;
  if (!state.client || !meta || !state.combos) return;

  const tooShort = state.combos.find((c) => c.keyPositions.length < 2);
  if (tooShort) {
    toast("キーが2つ未満のコンボがあります。キーを選ぶか、削除してください", true);
    return;
  }
  const tooLong = state.combos.find((c) => c.keyPositions.length > meta.maxKeys);
  if (tooLong) {
    toast(`このファームウェアで作れるのは ${meta.maxKeys} キーまでです`, true);
    return;
  }
  if (state.combos.length > meta.slots) {
    toast(`このファームウェアのコンボは ${meta.slots} 件までです`, true);
    return;
  }

  state.comboBusy = true;
  render();
  try {
    for (let slot = 0; slot < meta.slots; slot++) {
      const combo = state.combos[slot] ?? null;
      await state.client.setCombo(slot, combo && {
        keyPositions: combo.keyPositions,
        layers: combo.layers,
        timeoutMs: combo.timeoutMs ?? COMBO_DEFAULT_TIMEOUT_MS,
        binding: combo.bindings,
      });
    }
    await state.client.saveCombos();
    state.savedCombos = copyCombos(state.combos);
    toast("キーボードに書き込みました");
    track("save_success", { what: "combo" });
  } catch (error) {
    // The firmware refuses a rewrite while a combo is still held, because the
    // table renumbers itself and an in-flight press holds an index into it.
    const message = String(error.message ?? error);
    toast(message.includes("keys are down")
      ? "キーを押したままでは書き込めません。すべて離してから、もう一度お試しください"
      : message, true);
    // What reached the keyboard before the failure is unknown, so re-read
    // rather than leave the screen claiming something it cannot vouch for.
    await loadCombosFromDevice();
  }
  state.comboBusy = false;
  render();
}

/** Empties every slot on the keyboard and drops the saved copy, so it comes
 *  back on the combos built into its firmware. */
async function resetCombosOnDevice() {
  state.wipeConfirm = null;
  if (!state.client || !state.comboRuntime) return;
  state.comboBusy = true;
  render();
  try {
    await state.client.resetCombos();
    toast("キーボードのコンボをすべて消しました");
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.comboBusy = false;
  await loadCombosFromDevice();
}


// --- Macros: the keyboard's own slots ---------------------------------------
//
// A macro is a short list of steps the keyboard plays back: tap a key, hold
// one down, let it go, or wait. Firmware built with CONFIG_ZEN_RUNTIME_MACRO
// keeps a few slots it can rewrite while running. Firmware older than 2026-11
// does not, so the tab stays hidden until a keyboard says otherwise.
//
// A macro has no trigger of its own. It is reached from a combo, whose output
// can be "macro n" -- which is why this tab and the combo tab belong together.

// MACRO_OP itself comes from protocol.js, which has to know the wire values.
const MACRO_OP_LABEL = { 0: "押して離す", 1: "押したまま", 2: "離す", 3: "待つ" };

/** What a step reads as in the list. */
function macroStepLabel(step) {
  if (step.op === MACRO_OP.WAIT) return `${step.value} ms`;
  const binding = decodeBinding("key_press", step.value, 0);
  return describe(binding).main;
}

function macroChangeCount() {
  if (!state.macros || !state.savedMacros) return 0;
  return state.macros.filter(
    (m, i) => JSON.stringify(m.steps) !== JSON.stringify(state.savedMacros[i]?.steps ?? []),
  ).length;
}

/** How many keys a macro would still be holding when it ends. The firmware
 *  refuses anything but zero, so the editor refuses it too rather than
 *  letting someone press save and read an error. */
function macroHeld(steps) {
  return steps.reduce(
    (n, step) => n + (step.op === MACRO_OP.PRESS ? 1 : step.op === MACRO_OP.RELEASE ? -1 : 0), 0);
}

const macrosSendable = () => (state.macros ?? []).every((m) => macroHeld(m.steps) === 0);

const copyMacros = (macros) => macros.map((m) => ({ steps: m.steps.map((x) => ({ ...x })) }));

async function loadMacrosFromDevice() {
  const meta = state.macroRuntime;
  if (!state.client || !meta) return;

  state.macroBusy = true;
  render();
  try {
    const macros = [];
    for (let slot = 0; slot < meta.slots; slot++) {
      macros.push({ steps: (await state.client.getMacro(slot)).steps });
    }
    state.macros = macros;
    state.savedMacros = copyMacros(macros);
    if (state.macroSel >= meta.slots) state.macroSel = 0;
  } catch (error) {
    toast(deviceErrorMessage(error), true);
    state.macros = null;
  }
  state.macroBusy = false;
  render();
}

async function saveMacrosToDevice() {
  const meta = state.macroRuntime;
  if (!state.client || !meta || !state.macros) return;

  const tooLong = state.macros.findIndex((m) => m.steps.length > meta.maxSteps);
  if (tooLong >= 0) {
    toast(`マクロ ${tooLong + 1} が長すぎます（${meta.maxSteps} ステップまで）`, true);
    return;
  }

  state.macroBusy = true;
  render();
  try {
    for (let slot = 0; slot < meta.slots; slot++) {
      await state.client.setMacro(slot, state.macros[slot]?.steps ?? []);
    }
    await state.client.saveMacros();
    state.savedMacros = copyMacros(state.macros);
    toast("キーボードに書き込みました");
    track("save_success", { what: "macro" });
  } catch (error) {
    // The firmware refuses a macro that would leave a key held down, since
    // nothing would ever release it. That arrives as "invalid payload".
    const message = String(error.message ?? error);
    toast(message.includes("invalid payload")
      ? "押したままのキーが離されていないマクロがあります。「離す」を登録してください"
      : message, true);
    await loadMacrosFromDevice();
  }
  state.macroBusy = false;
  render();
}

async function resetMacrosOnDevice() {
  state.wipeConfirm = null;
  if (!state.client || !state.macroRuntime) return;
  state.macroBusy = true;
  render();
  try {
    await state.client.resetMacros();
    toast("キーボードのマクロをすべて消しました");
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.macroBusy = false;
  await loadMacrosFromDevice();
}

/** Appends one step to the slot on screen. Nothing reaches the keyboard until
 *  the save button, the same as every other editor here. */
function macroAdd(step) {
  const meta = state.macroRuntime;
  const macro = state.macros?.[state.macroSel];
  if (!macro || !meta) return;
  if (macro.steps.length >= meta.maxSteps) {
    toast(`1つのマクロは ${meta.maxSteps} ステップまでです`, true);
    return;
  }
  macro.steps.push(step);
  render();
}

function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Combos shown on a layer. No `layers` property means every layer, which is
 * what ZMK does, so those show up everywhere rather than being hidden. */
function combosOnLayer(layer) {
  if (!state.combos) return [];
  return state.combos.filter((c) => c.layers === null || c.layers.includes(layer));
}

function comboChanged(combo) {
  const before = (state.savedCombos ?? []).find((c) => c.uid === combo.uid);
  if (!before) return true;
  return JSON.stringify({ ...before, uid: 0 }) !== JSON.stringify({ ...combo, uid: 0 });
}

function comboChangeCount() {
  if (!state.combos || !state.savedCombos) return 0;
  const gone = state.savedCombos.filter((c) => !state.combos.some((x) => x.uid === c.uid)).length;
  return state.combos.filter(comboChanged).length + gone;
}

// --- Presets (this computer only) -------------------------------------------

function loadPresets() {
  const list = lsGet(LS.profiles, []);
  return Array.isArray(list) ? list : [];
}

function presetMeta(preset) {
  const from = snapshotKeyboard(preset.data ?? {});
  // Only when it is not this board: naming the board on every row would be
  // noise for the owner of one keyboard, which is nearly everyone.
  const board = from === KB.id ? "" : `${from ? KEYBOARDS[from].name : "別のキーボード"}・`;
  if (!preset.savedAt) return `${board}保存済み`;
  const d = new Date(preset.savedAt);
  if (Number.isNaN(d.getTime())) return `${board}保存済み`;
  return `${board}${d.getMonth() + 1}月${d.getDate()}日に保存`;
}

/** Everything a backup has to carry to put the keyboard back as it was.
 *
 *  Combos and macros were added to the keyboard long after this function was
 *  written, and leaving them out quietly made "バックアップ" a lie for anyone
 *  who had made one. A keyboard without the slots stores null for them, which
 *  reads back as "there was nothing to restore" rather than "clear them". */
function snapshot() {
  return {
    formatVersion: 2,
    // Which board this came off. A snapshot is a list of bindings by position,
    // and the same position means a different key on each board, so without
    // this a restore cannot tell "yours" from "someone else's".
    keyboard: KB.id,
    keymap: state.keymap.map((l) => ({ name: l.name, layerId: l.layerId, bindings: l.bindings.slice() })),
    pointer: pickWire(state.pointer),
    combos: state.comboLive && state.combos ? copyCombos(state.combos) : null,
    macros: state.macros ? copyMacros(state.macros) : null,
  };
}

function addPreset() {
  const list = loadPresets();
  const name = state.presetName.trim() || `プリセット ${list.length + 1}`;
  const entry = { name, savedAt: Date.now(), data: snapshot() };
  const at = list.findIndex((p) => p.name === name);
  if (at >= 0) list[at] = entry;
  else list.push(entry);
  lsSet(LS.profiles, list);
  state.presetName = "";
  state.lastPreset = name;
  toast(`「${name}」をこのパソコンに保存しました`);
  render();
}

function deletePreset(name) {
  lsSet(LS.profiles, loadPresets().filter((p) => p.name !== name));
  render();
}

/**
 * Apply a {keymap, pointer} snapshot. Writes are best-effort per binding: one
 * the wire protocol cannot represent is skipped rather than aborting the whole
 * restore. Nothing is written to flash — the save bar still gates that, so a
 * bad restore can be undone with 元に戻す.
 */
/** Which board a snapshot came off, or null if it matches none.
 *
 * Snapshots written before there was a second board carry no `keyboard`, so
 * fall back to the key count, which is as reliable: it is what identifies the
 * board on the wire too. */
function snapshotKeyboard(data) {
  if (data.keyboard && KEYBOARDS[data.keyboard]) return data.keyboard;
  const n = data.keymap?.[0]?.bindings?.length;
  return n === undefined ? null : keyboardForCount(n);
}

async function applySnapshot(data, label) {
  // Positions are matched index to index below. On the wrong board that writes
  // real bindings to the wrong keys instead of failing -- and the first two
  // rows have the same key count on both boards, so nothing further on would
  // even look odd. Refusing is the only honest answer.
  const from = snapshotKeyboard(data);
  if (from !== KB.id) {
    const name = from ? KEYBOARDS[from].name : "別のキーボード";
    toast(`${label}は${name}のものです。${KB.name}には読み込めません`, true);
    render();
    return;
  }

  state.busy = true;
  render();
  try {
    if (state.client && state.liveKeymap) {
      // Match layers positionally; layerId is only meaningful after a real
      // read and can be undefined for every layer in an old backup file.
      for (let li = 0; li < data.keymap.length; li++) {
        const from = data.keymap[li];
        const to = state.keymap[li];
        if (!to) continue;
        const count = Math.min(from.bindings.length, to.bindings.length);
        for (let i = 0; i < count; i++) {
          if (from.bindings[i] === to.bindings[i]) continue;
          const encoded = encodeBinding(from.bindings[i]);
          if (!encoded) continue;
          await state.client.setBinding(to.layerId, i, encoded.name, encoded.param1, encoded.param2);
          to.bindings[i] = decodeBinding(encoded.name, encoded.param1, encoded.param2);
        }
      }
    } else if (!state.client) {
      data.keymap.forEach((from, i) => {
        if (state.keymap[i]) state.keymap[i].bindings = from.bindings.slice();
      });
    }
    // else: a keymap-less peripheral — skip the keymap, still apply pointer.

    if (data.pointer) {
      Object.assign(state.pointer, pickWire(data.pointer));
      await pushAllSettings();
    }
    // Into the editors rather than onto the keyboard: combos and macros have
    // their own save button, and a restore that wrote straight through would
    // be the one place in the app where it does not.
    if (Array.isArray(data.combos) && state.comboRuntime) {
      state.combos = withUids(data.combos.map((c) => ({ ...c, keyPositions: c.keyPositions.slice() })));
      state.comboSel = null;
    }
    if (Array.isArray(data.macros) && state.macroRuntime) {
      state.macros = copyMacros(data.macros);
    }

    state.ed = parseInto(state.keymap[state.layer].bindings[state.sel]);
    toast(`${label}を読み込みました${state.client ? "（まだキーボードには保存していません）" : ""}`);
  } catch (error) {
    toast(`読み込みに失敗しました: ${error.message}`, true);
  }
  state.busy = false;
  render();
}

function exportFile() {
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `zen-configurator-backup-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  state.presetsOpen = false;
  toast("設定をファイルに書き出しました");
  render();
}

/**
 * Writes what the keyboard currently holds into a keymap.keymap.
 *
 * The way back from the Configurator to a source build. It writes into the
 * user's own file rather than generating one, because a keymap holds plenty
 * the keyboard never sees -- includes, behaviour definitions, layer names --
 * and regenerating would throw all of it away.
 *
 * Macros need translating rather than copying: on the keyboard they are
 * numbered slots played by `&zen_macro N`, and a source build has no slots,
 * so each becomes a ZMK macro node and the keys point at those instead.
 */
async function exportKeymapFile() {
  state.presetsOpen = false;
  if (!state.keymap?.length) {
    toast("先にキーボードをつないで、キー配置を読み込んでください", true);
    render();
    return;
  }
  state.busy = true;
  render();
  try {
    const file = await readKeymapFile({ pick: true });
    if (!file) {
      state.busy = false;
      render();
      return;
    }

    const macros = state.macros ?? [];
    const layers = state.keymap.map((l) => l.bindings.map((b) => rewriteMacroBinding(b, macros)));

    let out = writeKeymapLayers(file.text, layers);
    if (state.comboLive && state.combos) out = writeCombos(out, state.combos);
    if (macros.some((m) => m?.steps?.length)) {
      out = writeMacros(out, macros, { keycode: decodeModifiedKeycode });
    }

    if (canWriteKeymapInPlace()) {
      await window.__TAURI__.core.invoke("write_keymap", { path: file.label, contents: out });
      toast("keymap.keymap に書き出しました。ビルドして書き込むと反映されます");
      track("export_keymap", { mode: "in_place" });
    } else {
      downloadText(out, "keymap.keymap");
      toast("keymap.keymap を書き出しました。fork の config/ に置き換えてください");
      track("export_keymap", { mode: "download" });
    }
  } catch (error) {
    toast(deviceErrorMessage(error), true);
  }
  state.busy = false;
  render();
}

function importFile() {
  const input = document.getElementById("import-file");
  input.onchange = async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.keymap)) throw new Error("ファイルの形式が正しくありません");
      await applySnapshot(data, "ファイル");
    } catch (error) {
      toast(`読み込みに失敗しました: ${error.message}`, true);
      render();
    }
  };
  state.presetsOpen = false;
  render();
  input.click();
}

// --- Rendering helpers ------------------------------------------------------

const esc = (text) => String(text ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function svg(d, size = 16, sw = 2, extra = "") {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" ${extra}><path d="${d}"/></svg>`;
}
const cls = (...names) => names.filter(Boolean).join(" ");
const act = (name, a, b) => `data-act="${name}"${a !== undefined ? ` data-a="${esc(a)}"` : ""}${b !== undefined ? ` data-b="${esc(b)}"` : ""}`;

function pendingNotice(what) {
  return `<div class="notice">${svg(ICON.warn, 15, 2)}<span><b>${esc(what)}はまだキーボード側が対応していません。</b>
    画面の見た目だけ先に用意してあります。ファームウェアが対応したら、ここから設定できるようになります。</span></div>`;
}

// --- Slider definitions -----------------------------------------------------
//
// One table so the row markup, the live readout on drag and the device write
// all stay in step.
const SLIDERS = {
  pointerSpeed: {
    min: 20, max: 300, step: 5,
    fmt: (v) => `${v}%`, word: (v) => (v < 80 ? "ゆっくり" : v <= 125 ? "ふつう" : v <= 190 ? "速い" : "とても速い"),
  },
  scrollSpeed: {
    min: 20, max: 300, step: 5,
    fmt: (v) => `${v}%`, word: (v) => (v < 80 ? "ゆっくり" : v <= 125 ? "ふつう" : v <= 190 ? "速い" : "とても速い"),
  },
  angle: {
    min: -45, max: 45, step: 1,
    fmt: (v) => `${v > 0 ? "+" : ""}${v}°`, word: (v) => (v === 0 ? "まっすぐ" : v < 0 ? "左に傾ける" : "右に傾ける"),
  },
  glide: {
    min: 10, max: 100, step: 5,
    fmt: (v) => `${v}%`, word: (v) => (v <= 35 ? "短め" : v <= 70 ? "普通" : "長め"),
  },
  // Ranges mirror ZEN_POINTER_SETTINGS_AUTO_MOUSE_* in zen_pointer_settings.h;
  // the keyboard rejects a payload outside them.
  amAfter: {
    min: 0, max: 500, step: 10,
    fmt: (v) => `${v} ms`, word: (v) => (v <= 60 ? "短め" : v <= 150 ? "ふつう" : "長め"),
  },
  amBack: {
    min: 100, max: 2000, step: 50,
    fmt: (v) => `${(v / 1000).toFixed(2)} 秒`, word: (v) => (v <= 350 ? "すぐ" : v <= 700 ? "ふつう" : "ゆっくり"),
  },
  comboTerm: {
    min: 10, max: 200, step: 5,
    fmt: (v) => `${v} ms`, word: (v) => (v <= 35 ? "誤爆しにくい" : v <= 80 ? "ふつう" : "押しやすい"),
  },
};

/** Where the thumb sits, 0-100%, so CSS can paint the track either side. */
function sliderPct(key, value) {
  const s = SLIDERS[key];
  const pct = ((Number(value) - s.min) / (s.max - s.min)) * 100;
  return `${Math.max(0, Math.min(100, pct))}%`;
}

function sliderHtml(key, value) {
  const s = SLIDERS[key];
  return `<div class="slider">
      <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${value}"
        style="--p:${sliderPct(key, value)}" data-slider="${key}" data-f="slider-${key}" />
    </div>
    <div class="readout" data-readout="${key}">
      <div class="v">${esc(s.fmt(value))}</div>
      <div class="w">${esc(s.word(value))}</div>
    </div>`;
}

function settingRow({ title, desc, dirty, first, disabled, control }) {
  return `<div class="${cls("row", first && "first", disabled && "pending")}">
      <div class="row-label">
        <div class="t">${esc(title)}${dirty ? '<span class="dot dot-inline"></span>' : ""}</div>
        <div class="s">${desc}</div>
      </div>
      <div class="row-ctl">${control}</div>
    </div>`;
}

function switchHtml(on, action) {
  return `<button type="button" class="${cls("switch", on && "is-on")}" ${act(action)} aria-label="切り替え"><span></span></button>`;
}

// --- Render: header ---------------------------------------------------------

/** The half we are plugged into. Right on every shipping build; left on an
 *  LCD build, where the display takes the spi0 the trackball would use.
 *  Meaningless on a unibody board, which is why nothing asks on one. */
function thisSide() {
  const s = state.status;
  if (s?.side) return s.side;
  // Firmware older than the side byte. All of it is right-central, so the role
  // gives the side exactly -- do not just assume right, or plugging in the
  // left half of an existing keyboard would label it as the right one.
  return s?.role === "peripheral" ? "left" : "right";
}

function sideLabel(side) {
  return side === "left" ? "左手" : "右手";
}

/** What to put in the battery readouts, or null for a board that has none.
 *
 * The Uni runs off one alkaline cell through a boost converter. The converter
 * holds its output steady as the cell drains, so the ADC sees a flat voltage
 * and there is no charge to report -- the firmware answers 0xFF, and this
 * answers null, rather than either of them inventing a percentage. */
function batteries() {
  const s = state.status;
  if (!KB.split) return null;
  if (!state.client || !s) return { left: null, right: null };
  // Keyed off which half is plugged in, not off the role: reading the role as
  // "central means right" put the two batteries the wrong way round on an LCD
  // build, where the left half is the central.
  const here = thisSide();
  const near = s.localBattery;
  const far = s.role === "central" ? s.peripheralBattery : null;
  return here === "left" ? { left: near, right: far } : { left: far, right: near };
}

function batterySvg(pct) {
  const w = Math.round(15 * (pct ?? 0) / 100);
  // Accent everywhere, red only when it is actually about to die.
  const color = pct == null ? "var(--line)" : pct <= 20 ? "#D64521" : "var(--accent)";
  return `<svg viewBox="0 0 24 14" width="22" height="13">
      <rect x="1" y="1" width="19" height="12" rx="2.5" fill="none" stroke="var(--ink3)" stroke-width="1.4"/>
      <rect x="21" y="4.5" width="2" height="5" rx="1" fill="var(--ink3)"/>
      <rect x="3" y="3" width="${w}" height="8" rx="1.2" fill="${color}"/>
    </svg>`;
}

function renderHeader() {
  const connected = !!state.client;
  const s = state.status;
  const bat = batteries();
  const activeProfile = s && s.activeProfile != null ? s.activeProfile : -1;
  const isBle = s ? s.transport === "BLE" : false;
  // Which channels are registered is only known once the keyboard has told
  // us; without that table the dots say "in use" and nothing more.
  const table = state.bleProfiles;
  const bleDots = (table ? table.profiles : [0, 1, 2, 3, 4].map((index) => ({ index, bonded: false })))
    .map((p) => ({ n: p.index + 1, bonded: !!p.bonded, active: p.index === activeProfile }));

  // How this app is talking to the keyboard, which is not the same question
  // as where the keyboard sends its keys -- the segment beside this one
  // answers that, from the keyboard's own status. Someone can be editing over
  // Bluetooth while the keys go out over the cable, or the other way round.
  const appBle = state.transportKind === "ble";
  // Only Bluetooth is ever locked, and only firmware new enough to be
  // reachable that way reports the field at all.
  const locked = appBle && s?.locked === true;

  const connCard = connected
    ? `<div class="conn-card glass">
        <div class="conn-seg">
          <span class="conn-icon">${svg(appBle ? ICON.bt : ICON.usb, 15, 2.1)}</span>
          <div>
            <div class="conn-label">このアプリと</div>
            <div class="${cls("conn-value", locked ? "locked" : "ok")}">${appBle ? "Bluetoothで接続中" : "USBで接続中"}</div>
            ${locked ? `<div class="conn-lock-hint">接続キーを押すまで保存できません</div>` : ""}
          </div>
        </div>
        <span class="conn-rule"></span>
        <div class="conn-seg">
          <div>
            <div class="conn-label">キー入力の送り先</div>
            ${isBle
              ? `<div class="conn-out">
                  <span style="color:var(--accent-ink)">${svg(ICON.bt, 13, 2.1)}</span>
                  <span class="conn-value">Bluetooth</span>
                  <div class="ble-dots">${bleDots.map((d) => `
                    <span class="${cls("ble-dot", d.active && "is-active", !d.active && d.bonded && "is-known")}" title="接続先 ${d.n}（${d.active ? "使用中" : d.bonded ? "登録済み" : "空き"}）">${d.n}</span>`).join("")}
                  </div>
                </div>`
              : `<div class="conn-out">
                  <span style="color:var(--accent-ink)">${svg(ICON.usb, 13, 2.1)}</span>
                  <span class="conn-value">${s ? "USBケーブル" : "—"}</span>
                </div>`}
          </div>
        </div>
        ${bat ? `<span class="conn-rule"></span>
        <div class="conn-seg">
          <div>
            <div class="conn-label">電池</div>
            <div class="bat-list">
              <span class="bat"><span class="bat-side">左</span>${batterySvg(bat.left)}<span class="bat-pct">${bat.left == null ? "--" : bat.left + "%"}</span></span>
              <span class="bat"><span class="bat-side">右</span>${batterySvg(bat.right)}<span class="bat-pct">${bat.right == null ? "--" : bat.right + "%"}</span></span>
            </div>
          </div>
        </div>` : ""}
      </div>`
    : `<div class="disconn-card">
        <svg viewBox="0 0 64 28" width="52" height="23" fill="none" stroke="var(--ink3)" stroke-width="1.6" stroke-linejoin="round">
          <rect x="2" y="4" width="24" height="18" rx="4"/><rect x="38" y="4" width="24" height="18" rx="4"/>
          <circle cx="52" cy="17" r="3" fill="var(--line)" stroke="none"/><path d="M50 4V1M56 1h-6" stroke="var(--accent)"/>
        </svg>
        <div style="min-width:0">
          <div class="disconn-title">キーボードがつながっていません</div>
          <div class="disconn-sub">${KB.split ? "右手側を" : ""}USBケーブルでパソコンにつなぐか、Bluetoothでつないでください</div>
        </div>
      </div>`;

  return `<header class="hdr">
      <div class="brand">${logoSvg("zen", 15)}<span>Configurator</span></div>
      <div class="hdr-center">${connCard}</div>
      <div class="hdr-actions">
        <div class="pop-wrap">
          <button type="button" class="${cls("icon-btn", state.themeOpen && "is-open")}" ${act("theme-toggle")} title="表示の設定" aria-label="表示の設定">${svg(ICON.palette, 17, 1.9)}</button>
          ${state.themeOpen ? renderThemePanel() : ""}
        </div>
        <div class="pop-wrap">
          <button type="button" class="${cls("btn", state.presetsOpen && "is-open")}" ${act("presets-toggle")}>
            ${svg(ICON.cards, 15, 1.9)}プリセット${svg("M6 9l6 6 6-6", 13, 2.2)}
          </button>
          ${state.presetsOpen ? renderPresetPanel() : ""}
        </div>
        ${!connected && WebBluetoothTransport.supported() ? `<button type="button" class="btn" ${act("connect-ble")} ${state.busy ? "disabled" : ""} title="Bluetoothでつなぐ">
          ${svg(ICON.bt, 15, 2.1)}Bluetooth
        </button>` : ""}
        <button type="button" class="${cls("btn", !connected && "btn-accent")}" ${act(connected ? "disconnect" : "connect")} ${state.busy ? "disabled" : ""}>
          ${svg(ICON.usb, 15, 2.1)}${connected ? "切断" : "キーボードをつなぐ"}
        </button>
      </div>
    </header>`;
}

function renderThemePanel() {
  return `<div class="pop pop-theme">
      <div class="pop-head">
        <span class="pop-title">表示の設定</span>
        <span class="pop-tag">このパソコンに保存</span>
        <button type="button" class="pop-close" ${act("theme-toggle")} aria-label="閉じる">${svg(ICON.close, 14, 2.2)}</button>
      </div>
      <div class="pop-body">
        <div class="pop-label">モード</div>
        <div class="seg">
          <button type="button" class="${cls(!state.dark && "is-on")}" ${act("set-dark", "0")}>
            ${svg("M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z", 14)}ライト
          </button>
          <button type="button" class="${cls(state.dark && "is-on")}" ${act("set-dark", "1")}>
            ${svg("M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z", 14)}ダーク
          </button>
        </div>
      </div>
      <div class="pop-section">
        <div class="pop-label">テーマカラー</div>
        <div class="swatches">
          ${SWATCHES.map((hex) => `<button type="button" class="${cls(hex === state.accent && "is-on")}"
            style="background:${hex}${swatchEdge(hex) ? `;box-shadow:${swatchEdge(hex)}` : ""}" title="${hex}"
            ${act("set-accent", hex)}>${swatchMark(hexLum(hex), 13)}</button>`).join("")}
        </div>
        <div class="hex-row">
          <button type="button" class="hex-swatch" style="background:${state.accent}" title="色を選ぶ" ${act("pick-open", "accent")}></button>
          <div class="hex-field">
            <span>#</span>
            <input type="text" value="${esc(state.hexDraft)}" maxlength="7" spellcheck="false" placeholder="F0512B"
              class="${cls(state.hexInvalid && "is-bad")}" data-hex data-f="hex" />
          </div>
          <button type="button" class="btn-sm" ${act("reset-accent")} title="はじめの色に戻す">初期値</button>
        </div>
        ${state.hexInvalid ? '<div class="hex-error">6けたのカラーコード（例：F0512B）を入力してください</div>' : ""}
        ${state.pick === "accent" ? renderPicker("accent", state.accent) : ""}
        <div class="theme-preview">
          <span class="lead">見え方</span>
          <span class="a">A</span>
          <span class="pill">選択中</span>
          <span class="solid">保存</span>
        </div>
      </div>
      <div class="pop-foot">
        <span class="lead">起動アニメーション</span>
        <button type="button" class="btn-ring" ${act("splash-replay")}>${svg(ICON.reset, 12)}もう一度見る</button>
      </div>
    </div>`;
}

function renderPresetPanel() {
  const presets = loadPresets();
  return `<div class="pop pop-presets">
      <div class="preset-intro">
        <div style="display:flex;align-items:center;gap:8px">
          ${svg(ICON.cards, 16, 1.9)}
          <span class="pop-title">プリセット</span>
          <span class="pop-tag">このパソコンに保存</span>
          <button type="button" class="pop-close" ${act("presets-toggle")} aria-label="閉じる">${svg(ICON.close, 14, 2.2)}</button>
        </div>
        <p>いまの設定をひとまとめにして、名前を付けて取っておけます。読み込んだ内容は、各画面の保存ボタンを押すまでキーボードには記録されません。</p>
      </div>
      <div class="preset-list">
        ${presets.length === 0
          ? '<div style="font-size:12px;color:var(--ink3);padding:10px">まだプリセットはありません</div>'
          : presets.map((p) => `<div class="${cls("preset-row", p.name === state.lastPreset && "is-last")}">
              <div style="flex:1;min-width:0">
                <div style="display:flex;align-items:center;gap:6px">
                  <span class="preset-name">${esc(p.name)}</span>
                  ${p.name === state.lastPreset ? '<span class="preset-badge">最後に読み込み</span>' : ""}
                </div>
                <div class="preset-meta">${esc(presetMeta(p))}</div>
              </div>
              <button type="button" class="btn-sm" ${act("preset-apply", p.name)} ${snapshotKeyboard(p.data ?? {}) === KB.id ? "" : "disabled"}>読み込む</button>
              <button type="button" class="preset-del" ${act("preset-delete", p.name)} title="削除" aria-label="削除">${svg(ICON.trash + "M10 11v6M14 11v6", 14)}</button>
            </div>`).join("")}
      </div>
      <div class="preset-add">
        <div class="lead" style="margin-bottom:7px">今の設定をプリセットに追加</div>
        <div class="field-row">
          <input type="text" placeholder="名前（例: 仕事用）" value="${esc(state.presetName)}" data-preset-name data-f="preset-name" />
          <button type="button" class="btn-dark" ${act("preset-add")}>追加</button>
        </div>
      </div>
      <div class="preset-files">
        <div class="lead">バックアップ</div>
        <p>キー配置・マウス操作・コンボ・マクロを <code>.json</code> にまとめます。<strong>この画面に戻すためのもの</strong>で、ファームウェアのビルドには使えません。</p>
        <button type="button" ${act("export")}>${svg(ICON.download, 15, 1.9)}バックアップを書き出す</button>
        <button type="button" ${act("import")}>${svg(ICON.upload, 15, 1.9)}バックアップを読み込む</button>
      </div>
      <div class="preset-files">
        <div class="lead">keymap.keymap に書き出す</div>
        <p>いまの設定を <strong>GitHub でビルドできる形</strong>に変換します。お手元の <code>config/keymap.keymap</code> を選ぶと、その中身を書き替えたものを返します。Configurator で作ったコンボとマクロも一緒に入ります。</p>
        <button type="button" ${act("export-keymap")} ${state.client ? "" : "disabled"}>${svg(ICON.download, 15, 1.9)}keymap.keymap に書き出す</button>
        ${state.client ? "" : '<span class="preset-reset-note">キーボードをつなぐと押せます</span>'}
      </div>
      <div class="preset-reset">
        <div class="lead">キーボードを出荷時に戻す</div>
        <p>この画面で変更したキー配置・マウス操作・コンボ・マクロを、キーボードから消します。ファームウェアに入っている元の設定に戻ります。無線の登録は消えません。</p>
        <button type="button" class="btn-danger-plain" ${act("keyboard-reset")} ${state.client ? "" : "disabled"}>
          ${svg(ICON.reset, 15, 1.9)}出荷時の設定に戻す
        </button>
        ${state.client ? "" : '<span class="preset-reset-note">キーボードをつなぐと押せます</span>'}
      </div>
    </div>`;
}

// --- Render: left rail ------------------------------------------------------

/** The ZEN wordmark or Z mark, inline so it can take currentColor. */
function logoSvg(which, height, extra = "") {
  const l = LOGO[which];
  return `<svg viewBox="0 0 ${l.w} ${l.h}" height="${height}" ${extra} role="img" aria-label="ZEN"><path d="${l.d}" fill="currentColor"/></svg>`;
}

const ALL_TABS = [
  { id: "keymap", short: "キー", label: "キー配置", icon: "keyboard" },
  { id: "combo", short: "コンボ", label: "コンボ", icon: "combo" },
  // Only firmware with editable macro slots has anything to show here, and
  // there is no file fallback the way combos have one, so the tab stays
  // hidden until the keyboard answers GET_MACRO_META.
  { id: "macro", short: "マクロ", label: "マクロ", icon: "bolt", needsMacro: true },
  { id: "pointer", short: "マウス", label: "マウス操作", icon: "mousetab" },
  { id: "bt", short: "BT", label: "Bluetooth", icon: "bt" },
  { id: "color", short: "カラー", label: "キーボードの色", icon: "palette" },
];

const TABS_FOR = () => ALL_TABS.filter((t) => !t.needsMacro || state.macroRuntime);

function renderRail(counts) {
  const dirty = {
    keymap: counts.key > 0,
    combo: comboChangeCount() > 0,
    pointer: counts.pointer > 0,
    macro: macroChangeCount() > 0,
  };
  const TABS = TABS_FOR();
  return `<nav class="rail glass">
      <div class="rail-mark" title="ZEN Configurator">${logoSvg("z", 20, 'width="20"')}</div>
      ${TABS.map((t) => `<button type="button" class="${cls("rail-btn", state.tab === t.id && "is-on")}" ${act("tab", t.id)} title="${t.label}">
        <span class="rail-icon">${svg(ICON[t.icon], 20, 1.6)}</span>
        <span class="rail-label">${t.short}</span>
        ${dirty[t.id] ? '<span class="rail-dot"></span>' : ""}
      </button>`).join("")}
    </nav>`;
}

// --- Render: keyboard -------------------------------------------------------

function keyFontSize(main) {
  const glyph = main.length === 1 && !/[A-Za-z0-9]/.test(main);
  if (glyph) return "calc(var(--ku) * 4)";
  if (main.length <= 2) return "calc(var(--ku) * 3.5)";
  if (main.length <= 4) return "calc(var(--ku) * 2.7)";
  return "calc(var(--ku) * 2.2)";
}

/** The tint, laid over whatever is beneath it, as one flat CSS layer.
 *  @p strong is used instead of @p normal for a dark tint, which needs more of
 *  itself to read as that colour at all. "NONE" is clear acrylic: no tint, just
 *  the glass. */
function tintLayer(tint, normal, strong) {
  if (tint === "NONE") return "linear-gradient(rgba(255,255,255,0), rgba(255,255,255,0))";
  const pct = hexLum(tint) < 0.25 ? strong : normal;
  const a = `color-mix(in srgb, ${tint} ${pct}%, transparent)`;
  return `linear-gradient(${a}, ${a})`;
}

const FROST_GLASS = "linear-gradient(rgba(246,248,250,.56), rgba(246,248,250,.56))";
const CLEAR_GLASS = "linear-gradient(rgba(240,243,247,.20), rgba(240,243,247,.20))";

/** What the board under an acrylic plate is seen through: the tint, then the
 *  glass itself. Frosted glass is milkier, so its tint is laid on lighter. */
function acrylVeil(mat, tint) {
  return mat === "frost"
    ? `${tintLayer(tint, 30, 46)}, ${FROST_GLASS}`
    : `${tintLayer(tint, 34, 50)}, ${CLEAR_GLASS}`;
}

/** The top plate as currently chosen, whichever of the two it is. */
function plateOf(L) {
  const mat = L.mat || "solid";
  return {
    mat,
    acryl: mat !== "solid",
    frost: mat === "frost",
    plate: L.plate || MODELS[L.model].plate,
    tint: L.tint || "NONE",
  };
}

/** The case, bumper, plate, socket and ball, as CSS variables for .board.
 *
 * The colour tab always shows the real colours (you are picking them); every
 * other tab only does so while "キー設定の画面にも反映する" is on, and
 * otherwise falls back to the neutral frosted look. */
function boardLook() {
  const L = state.look;
  const use = state.tab === "color" || L.reflect;
  const { mat, acryl, frost, plate, tint } = plateOf(L);
  // An acrylic plate shows the board underneath -- but only when the preview
  // is showing the user's own keyboard at all, and only on a board there are
  // photographs of. Without them an acrylic plate falls back to the tinted
  // look rather than putting a flat grey where the PCB should be.
  const pcb = use && acryl && KB.pcbArt;
  // A dark plate needs its inner highlight darkened too, or the white rim of
  // the light theme draws a bright outline around it.
  const dark = !acryl && hexLum(plate) < 0.3;
  // The BMP BOOST cover is an opaque part: it stays the model's colour even
  // when everything around it has gone transparent.
  const cover = MODELS[L.model].plate;

  const vars = {
    // How big a key unit is on this board; see --ku in app.css. Written here
    // rather than as a class so that the keyboard table stays the one place
    // that knows a board's proportions.
    ku: KB.ku,
    // Under acrylic this is what shows through the cut-outs in the board.
    "case-bg": pcb ? "#E9EAEC" : !use ? "var(--acrylic)"
      : `linear-gradient(150deg, color-mix(in srgb, ${plate} 88%, #FFFFFF) 0%, ${plate} 55%, color-mix(in srgb, ${plate} 92%, #FFFFFF) 100%)`,
    bumper: use ? L.bumper : "var(--case-frame)",
    "case-shadow": use && dark
      ? "inset 0 0 0 1px rgba(255,255,255,.05), inset 0 1px 0 rgba(255,255,255,.07), inset 0 0 0 calc(var(--ku) * .8) rgba(0,0,0,.18), 0 calc(var(--ku) * 3) calc(var(--ku) * 6) calc(var(--ku) * -3.5) rgba(0,0,0,.55)"
      : "inset 0 0 0 1px var(--case-rim), inset 0 1px 0 var(--glass-hi), inset 0 0 0 calc(var(--ku) * .8) var(--acrylic-edge), 0 calc(var(--ku) * 3) calc(var(--ku) * 6) calc(var(--ku) * -3.5) var(--glass-shadow)",
    "plate-bg": pcb ? cover : !use ? "var(--fill)" : `color-mix(in srgb, ${plate} 84%, #FFFFFF)`,
    "plate-bd": pcb ? (L.model === "black" ? "rgba(255,255,255,.08)" : "rgba(21,27,43,.10)")
      : !use ? "var(--line)" : dark ? "rgba(255,255,255,.07)" : "rgba(21,27,43,.08)",
    // Over acrylic the cover is lifted off the plate rather than flush with it.
    "cover-shadow": pcb
      ? "inset 0 calc(var(--ku) * -.4) 0 rgba(0,0,0,.06), 0 calc(var(--ku) * .4) calc(var(--ku) * 1) calc(var(--ku) * -.4) rgba(21,27,43,.35)"
      : "inset 0 calc(var(--ku) * -.4) 0 rgba(0,0,0,.05)",
    "housing-bg": pcb ? (frost ? "rgba(236,238,241,.78)" : "rgba(236,238,241,.55)")
      : !use ? "var(--fill)" : `color-mix(in srgb, ${plate} 90%, #FFFFFF)`,
    "housing-bd": pcb ? "rgba(255,255,255,.55)"
      : !use ? "var(--line)" : dark ? "rgba(255,255,255,.07)" : "rgba(21,27,43,.08)",
    "ball-bg": !use
      ? "radial-gradient(circle at 36% 30%,var(--surface) 0%,var(--fill2) 45%,var(--line-strong) 100%)"
      : `radial-gradient(circle at 36% 30%, color-mix(in srgb, ${L.ball} 30%, #FFFFFF) 0%, ${L.ball} 52%, color-mix(in srgb, ${L.ball} 72%, #000000) 100%)`,
    "ball-bd": !use ? "var(--line-strong)" : `color-mix(in srgb, ${L.ball} 80%, #000000)`,
    "pcb-veil": acrylVeil(mat, tint),
    "pcb-filter": frost ? "blur(2.5px) saturate(.85)" : "none",
    "pcb-sheen": frost
      ? "linear-gradient(150deg, rgba(255,255,255,.42) 0%, rgba(255,255,255,.18) 45%, rgba(255,255,255,.34) 100%)"
      : "linear-gradient(150deg, rgba(255,255,255,.30) 0%, rgba(255,255,255,0) 38%, rgba(255,255,255,0) 70%, rgba(255,255,255,.16) 100%)",
  };
  return { use, pcb, style: Object.entries(vars).map(([k, v]) => `--${k}:${v}`).join(";") };
}

/** Background, legend and shadow for one key, in the order they win:
 *  selection beats everything, then the painted cap, then the binding style. */
function keyLook(d, selected, index, useLook) {
  const CAP = "inset 0 calc(var(--ku) * -.55) 0 rgba(23,22,20,.05), 0 calc(var(--ku) * .45) 0 var(--cap-edge), 0 calc(var(--ku) * 1.2) calc(var(--ku) * 1.6) calc(var(--ku) * -1) rgba(23,22,20,.35)";
  if (selected) {
    return {
      bg: "var(--accent)", fg: "var(--on-accent)", bd: "var(--accent-ink)", bs: "solid",
      tagFg: "rgba(255,255,255,.85)",
      shadow: "inset 0 calc(var(--ku) * -.55) 0 rgba(0,0,0,.08), 0 calc(var(--ku) * .45) 0 var(--accent-ink), 0 calc(var(--ku) * 1.4) calc(var(--ku) * 2) calc(var(--ku) * -1) color-mix(in srgb, var(--accent) 60%, transparent)",
    };
  }
  if (useLook) return capLook(state.look.paint[index] || state.look.cap, d.style);
  if (KB.arrowKeys.includes(index)) {
    return {
      bg: "var(--cap-orange)", fg: "#FFFFFF", bd: "var(--cap-orange-bd)", bs: "solid",
      tagFg: "rgba(255,255,255,.85)",
      shadow: "inset 0 calc(var(--ku) * -.55) 0 rgba(0,0,0,.06), 0 calc(var(--ku) * .45) 0 var(--cap-orange-edge), 0 calc(var(--ku) * 1.2) calc(var(--ku) * 1.6) calc(var(--ku) * -1) rgba(23,22,20,.35)",
    };
  }
  if (d.style === "trans") return { bg: "var(--fill)", fg: "var(--mute)", bd: "var(--line-strong)", bs: "dashed", tagFg: "var(--ink3)", shadow: "none" };
  if (d.style === "none") return { bg: "var(--fill2)", fg: "var(--mute)", bd: "var(--line)", bs: "solid", tagFg: "var(--ink3)", shadow: "inset 0 calc(var(--ku) * .4) calc(var(--ku) * .8) rgba(23,22,20,.06)" };
  if (d.style === "special") return { bg: "var(--accent-tint)", fg: "var(--ink)", bd: "var(--accent-soft)", bs: "solid", tagFg: "var(--accent-ink)", shadow: CAP.replace("var(--cap-edge)", "var(--accent-soft)") };
  return { bg: "var(--surface)", fg: "var(--ink)", bd: "var(--line)", bs: "solid", tagFg: "var(--ink3)", shadow: CAP };
}

function renderBoards() {
  const comboMode = state.tab === "combo";
  const colorMode = state.tab === "color";
  const layer = state.keymap[state.layer];
  const savedLayer = state.saved[state.layer];
  const layerCombos = combosOnLayer(state.layer);
  const selCombo = (state.combos ?? []).find((c) => c.uid === state.comboSel) || null;
  const bat = batteries();
  const board = boardLook();

  const keys = POS.map((p, i) => {
    const binding = layer.bindings[i];
    const d = describe(binding);
    const inSel = comboMode && !!selCombo && selCombo.keyPositions.includes(i);
    const sel = colorMode ? false : comboMode ? inSel : (state.active && i === state.sel);
    const look = keyLook(d, sel, i, !sel && board.use);
    const changed = !colorMode && savedLayer && binding !== savedLayer.bindings[i];
    const nums = comboMode ? layerCombos.map((c, ci) => (c.keyPositions.includes(i) ? String(ci + 1) : null)).filter(Boolean) : [];
    const { left, colN } = keyWhere(i);
    const style = [
      `grid-area:${p.y + 1} / ${colN}`,
      `font-size:${keyFontSize(d.main)}`,
      `background:${look.bg}`, `color:${look.fg}`,
      `border-color:${look.bd}`, `border-style:${look.bs}`,
      `box-shadow:${look.shadow}`,
    ].join(";");
    const title = colorMode ? "クリックするとこのキーを塗ります" : sentence(binding);
    return {
      left,
      html: `<button type="button" class="key" style="${style}" title="${esc(title)}" ${act("key", String(i))}>
          ${d.tag ? `<span class="key-tag" style="color:${look.tagFg}">${esc(d.tag)}</span>` : ""}
          <span class="key-main">${esc(d.main)}</span>
          ${nums.length ? `<span class="key-badge" style="background:${inSel ? "var(--on-accent)" : "var(--inv)"};color:${inSel ? "var(--accent)" : "var(--inv-fg)"}">${esc(nums.join("·"))}</span>` : ""}
          ${changed ? `<span class="key-dot" style="background:${sel ? "var(--on-accent)" : "var(--accent)"}"></span>` : ""}
        </button>`,
    };
  });

  const lcd = (side, value) => `<div class="lcd lcd-${side}"><span class="cap">BATTERY</span><span class="val">${value == null ? "--" : value + "%"}</span></div>`;

  // The board seen through an acrylic plate. Two layers rather than one: the
  // sheen must not pick up the frost blur applied to the board itself.
  const pcb = (side) => (board.pcb
    ? `<div class="pcb pcb-${side}" aria-hidden="true"></div><div class="pcb pcb-sheen" aria-hidden="true"></div>`
    : "");

  const trackball = `<button type="button" class="tb" ${act("tab", "pointer")} title="マウス操作の設定へ">
            <span class="tb-socket"><span class="tb-ball"></span></span>
          </button>`;

  // One board, so no halves to label and no second battery to show. The Uni
  // runs off a single alkaline cell through a boost converter, which hides the
  // cell's voltage from the ADC -- the firmware answers "unknown" rather than
  // invent a percentage, and the preview says nothing rather than show "--%"
  // in a slot that will never fill.
  if (!KB.split) {
    return `<div class="boards">
      <div class="board-wrap board-wrap-uni">
        <div class="board board-uni" style="${board.style}">
          ${keys.map((k) => k.html).join("")}
          ${trackball}
        </div>
        <div class="board-label">${esc(KB.name)}</div>
      </div>
    </div>`;
  }

  return `<div class="boards">
      <div class="board-wrap">
        <div class="board" style="${board.style}">
          ${pcb("l")}
          <div class="plate plate-l"></div>
          ${keys.filter((k) => k.left).map((k) => k.html).join("")}
          ${lcd("l", bat.left)}
        </div>
        <div class="board-label">左手</div>
      </div>
      <div class="board-wrap">
        <div class="board" style="${board.style}">
          ${pcb("r")}
          <div class="plate plate-r"></div>
          ${keys.filter((k) => !k.left).map((k) => k.html).join("")}
          ${trackball}
          ${lcd("r", bat.right)}
        </div>
        <div class="board-label">${sideLabel(thisSide())}<i> · </i>USBでつなぐ側</div>
      </div>
    </div>`;
}

function renderLayerRow() {
  const comboMode = state.tab === "combo";
  return `<div class="layer-row">
      <span class="layer-row-label">レイヤー</span>
      <span class="tip-wrap">
        <span class="tip-mark" ${act("tip")}>?</span>
        ${state.tip ? '<span class="tip-body">レイヤーは、キー配置の「ページ」です。0番がふだん使うページで、レイヤー切替キーを押すと別のページに切り替わります（スマホのキーボードで数字・記号に切り替えるのと同じ考え方です）。</span>' : ""}
      </span>
      ${state.keymap.map((l, i) => {
        const on = i === state.layer;
        const empty = l.bindings.every((b) => b === "&trans");
        const name = state.layerNames[i] || "";
        const dirty = state.saved[i] && l.bindings.some((b, j) => b !== state.saved[i].bindings[j]);
        const comboN = combosOnLayer(i).length;
        return `<button type="button" class="${cls("layer-chip", on && "is-on")}" ${act("layer", String(i))} title="レイヤー ${i}${name ? "：" + esc(name) : ""}">
          <span class="${cls("layer-num", empty && !on && "is-empty")}">${i}</span>
          <span class="${cls("layer-name", !name && "is-unnamed")}">${esc(name || (empty ? "空き" : "名前なし"))}</span>
          ${comboMode && comboN ? `<span class="layer-combo-n">${comboN}</span>` : ""}
          ${dirty ? '<span class="dot"></span>' : ""}
        </button>`;
      }).join("")}
      <button type="button" class="btn-plain" style="margin-left:auto" ${act("rename")} title="レイヤーの名前を変える">${svg(ICON.edit, 13)}名前を変える</button>
    </div>
    ${state.renaming ? `<div class="rename-row">
      <span>レイヤー ${state.layer} の名前</span>
      <input type="text" value="${esc(state.layerNames[state.layer] || "")}" placeholder="例: 記号" data-layer-name data-f="layer-name" />
      <span class="rename-note">${svg(ICON.cards, 13, 1.9)}名前はこのパソコンにだけ保存されます（キーボードには記録されません）</span>
      <button type="button" class="btn-dark" ${act("rename")}>完了</button>
    </div>` : ""}
    ${state.layer === SCROLL_LAYER ? `<div class="notice" style="margin-top:10px">${svg(ICON.scroll, 15, 2)}<span>
      <b>このレイヤー（スクロール用レイヤー）がオンの間は、トラックボール操作が上下左右のスクロールになります。</b>
      デフォルトのキーマップでは、レイヤー 1 の <b>I</b> キーで呼び出します。
      他のキーからこのレイヤーに入るようにすると、その場合も同じくスクロールになります。
      記号などをキーマップに登録したい場合は、このレイヤー以外の空いているレイヤーをお使いください。
    </span></div>` : ""}`;
}

function renderBoardCard() {
  const comboMode = state.tab === "combo";
  const colorMode = state.tab === "color";
  const selCombo = (state.combos ?? []).find((c) => c.uid === state.comboSel) || null;

  const title = colorMode ? "キーボードの色" : comboMode ? "同時押しするキーを選ぶ" : "レイヤーとキーを選ぶ";
  const hint = colorMode
    ? "お使いのキーボードと同じ色にすると、キー設定の画面でも同じ見た目で表示されます"
    : comboMode
      ? (selCombo ? "キーをクリックすると、選んでいるコンボに追加 / 外せます" : "下でコンボを選ぶか追加してください")
      // Without a keymap read back from the keyboard this is sampleKeymap(),
      // so "現在の設定" would be a claim about settings nobody has looked at.
      : state.client && state.liveKeymap
        ? "現在の設定が表示されています。変えたいキーをクリックしてください"
        : "標準のキー配置です。キーボードをつなぐと、入っている設定を読み込みます";

  let legend = "";
  if (comboMode) {
    legend = `<div class="legend">
        <span><i class="k-sel">J</i>選んでいるコンボのキー</span>
        <span><i class="k-badge">2</i>そのキーを使っているコンボの番号</span>
        <span style="color:var(--ink3)">キーをクリックすると、選んでいるコンボに追加 / 外します</span>
      </div>`;
  } else if (!colorMode) {
    legend = `<div class="legend">
        <span><i>A</i>ふつうのキー</span>
        <span><i class="k-special">L</i>特別な動き（レイヤー・マウスなど）</span>
        <span><i class="k-trans">▽</i>下のレイヤーと同じ</span>
        <span><i class="k-none">—</i>何もしない</span>
        <span><span class="dot"></span>まだ保存していない変更</span>
      </div>`;
  }

  return `<section class="card card-pad glass">
      <div class="card-head">
        <span class="card-title">${title}</span>
        <span class="card-note">${hint}</span>
      </div>
      ${colorMode ? "" : renderLayerRow()}
      ${renderBoards()}
      ${legend}
    </section>`;
}

// --- Render: key editor -----------------------------------------------------

function renderEditor() {
  const binding = state.keymap[state.layer].bindings[state.sel];
  const d = describe(binding);
  const { colN, rowN, hand } = keyWhere(state.sel);
  // The Uni is one board, so there is no half to name -- and guessing which
  // hand reaches a key would be a claim about how someone types.
  const posText = `${hand ? hand + "・" : ""}レイヤー ${state.layer}`;

  if (!state.active) {
    return `<section class="editor is-idle">
        <div class="ed-head"><span class="t">選んだキーの役割を決める</span></div>
        <div class="ed-idle">
          <div class="ed-idle-art">
            <div class="cap"></div>
            <svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l6 16 2.5-6.5L20 10z" fill="var(--surface)" stroke="var(--ink3)" stroke-width="1.6" stroke-linejoin="round"/></svg>
          </div>
          <div class="lead">上のキーボードで、変えたいキーをクリックしてください</div>
          <div class="sub">選ぶと、ここでそのキーの役割（文字・レイヤー切替・マウスなど）を変えられます</div>
        </div>
      </section>`;
  }

  const role = LAYER_MODE[state.ed.kind] ? "layer" : state.ed.kind;
  const prevSize = d.main.length <= 2 ? "26px" : d.main.length <= 4 ? "18px" : "14px";

  return `<section class="editor">
      <div class="ed-head">
        <span class="t">選んだキーの役割を決める</span>
        <span class="pos">${posText} ・ 上から ${rowN} 段目 ・ 左から ${colN} 番目</span>
        <button type="button" class="btn-plain" ${act("deselect")}>${svg(ICON.close, 12, 2.4)}選択をやめる</button>
      </div>
      <div class="ed-cols">
        <div class="ed-sel">
          <div class="ed-sub">選んでいるキー</div>
          <div class="prev-row">
            <div class="${cls("prev-cap", d.style === "special" && "is-special", d.style === "trans" && "is-trans", d.style === "none" && "is-none")}">
              ${d.tag ? `<span class="tag">${esc(d.tag)}</span>` : ""}
              <span class="main" style="font-size:${prevSize}">${esc(d.main)}</span>
            </div>
            <div class="prev-pos">${posText}<br>上から ${rowN} 段目<br>左から ${colN} 番目</div>
          </div>
          <div class="ed-sentence">${esc(sentence(binding))}</div>
          ${state.client && state.liveKeymap ? `<div class="ed-live">${svg(ICON.bolt, 14)}変えるとすぐキーボードで試せます</div>` : ""}
          ${state.client && !state.liveKeymap ? `<div class="ed-live" style="color:var(--danger)">${esc(state.noKeymapReason)}</div>` : ""}
          <div class="ed-adv">
            <button type="button" ${act("advanced")}>${svg(state.advanced ? "M6 15l6-6 6 6" : "M9 6l6 6-6 6", 12, 2.2)}上級者向け：コードで入力</button>
            ${state.advanced ? `<input type="text" value="${esc(binding)}" spellcheck="false" data-raw data-f="raw" />` : ""}
          </div>
        </div>

        <div class="ed-roles">
          <div class="ed-sub">このキーの役割</div>
          ${rolesForKeyboard().map((r) => {
            const why = roleUnavailable(r);
            return `<button type="button" class="${cls("role", r.id === role && "is-on")}" ${act("role", r.id)} ${why ? "disabled" : ""}>
              <span class="role-icon">${svg(ICON[r.id], 16)}</span>
              <span style="min-width:0">
                <span class="role-label">${r.label}</span>
                <span class="role-sub">${why || r.sub}</span>
              </span>
            </button>`;
          }).join("")}
        </div>

        <div class="ed-detail glass">${renderEditorDetail()}</div>
      </div>
    </section>`;
}

function renderEditorDetail() {
  const e = state.ed;
  if (e.kind === "trans") {
    return `<div class="explain">
        <div class="trans-art">
          <div class="a">レイヤー ${state.layer}</div>
          <div class="b">レイヤー 0</div>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14M7 13l5 5 5-5"/></svg>
        </div>
        <p>このレイヤーでは何も決めず、<b>下のレイヤー（ふだんはレイヤー 0）と同じ動き</b>をします。<br>レイヤーを切り替えても、よく使うキーをそのまま使いたいときに便利です。</p>
      </div>`;
  }
  if (e.kind === "zen_unlock") {
    return `<div class="explain">
        <div class="unlock-art-key">${svg(ICON.bt, 22, 2)}</div>
        <p>このキーを押すと、<b>パソコンからこのキーボードを見つけられる</b>ようになります。<br>
        押してから1分のあいだだけ、Bluetoothの一覧に出てきます。</p>
      </div>`;
  }
  if (e.kind === "zen_macro") {
    const macros = state.macros ?? [];
    const sel = e.macroSlot ?? 0;
    const chosen = macros[sel];
    return `<div class="explain" style="align-items:stretch;gap:14px">
        <div style="width:100%">
          <div class="ed-sub">どのマクロを実行しますか</div>
          <div class="cats" style="margin-top:6px">
            ${(macros.length ? macros : [{ steps: [] }]).map((m, i) => `<button type="button" class="${cls("cat", i === sel && "is-on")}" ${act("macro-slot", String(i))}>
              マクロ${i + 1}<span style="opacity:.6;margin-left:6px">${m.steps.length ? `${m.steps.length} ステップ` : "空"}</span>
            </button>`).join("")}
          </div>
          <div class="combo-hint" style="margin-top:10px">
            ${chosen && chosen.steps.length
              ? `押すと ${chosen.steps.map((step) => esc(macroStepLabel(step))).join(" → ")} の順に送ります。`
              : "このマクロはまだ空です。中身を決めないと、押しても何も起きません。"}
          </div>
          <button type="button" class="${cls("btn", !(chosen && chosen.steps.length) && "btn-accent")}" ${act("tab", "macro")} style="margin-top:4px">
            ${svg(ICON.bolt, 14, 1.9)}マクロ${sel + 1}の中身を編集する
          </button>
          <div class="combo-hint">
            中身を変えても、このキーの割り当てはそのままです。マクロ側を編集すれば動きが変わります。
          </div>
        </div>
      </div>`;
  }
  if (e.kind === "none") {
    return `<div class="explain" style="gap:18px">
        <div class="none-art">—</div>
        <p>このキーを押しても<b>何も起きません</b>。<br>誤って押しやすい場所を無効にしたいときに使います。</p>
      </div>`;
  }
  if (LAYER_MODE[e.kind]) {
    return `<div>
        <div class="detail-h">どう切り替えますか？</div>
        <div class="mode-grid">
          ${["mo", "tog", "to", "sl"].map((k) => {
            const m = LAYER_MODE[k];
            return `<button type="button" class="${cls("mode-card", k === e.kind && "is-on")}" ${act("layer-mode", k)}>
              <svg viewBox="0 0 64 20" width="64" height="20" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${m.wave}" stroke-width="2"/></svg>
              <span class="l">${m.label}</span><span class="s">${m.sub}</span>
            </button>`;
          }).join("")}
        </div>
        <div class="detail-h">どのレイヤーへ？</div>
        <div class="layerargs">
          ${state.keymap.map((_l, i) => `<button type="button" class="${cls("layerarg", i === e.layerArg && "is-on")}" ${act("layer-arg", String(i))}>
            <span class="n">${i}</span>${esc(state.layerNames[i] || `レイヤー ${i}`)}
          </button>`).join("")}
        </div>
      </div>`;
  }
  if (e.kind === "mkp" || e.kind === "bt" || e.kind === "out") {
    const config = {
      mkp: { title: "どのボタンにしますか？", opts: MOUSE_OPTS.map((o) => ({ ...o, d: MOUSE_BODY })), note: "" },
      bt: { title: "どの操作にしますか？", opts: BT_OPTS.map((o) => ({ ...o, d: o.d || ICON.bt })), note: "接続先は、Bluetoothでつなぐ機器（パソコン・タブレットなど）を最大5台まで登録しておける場所です。" },
      out: { title: "キー入力をどこへ送りますか？", opts: OUT_OPTS, note: "USBケーブルとBluetoothの両方でつながっているとき、どちらの機器に文字を送るかを決めます。" },
    }[e.kind];
    return `<div>
        <div class="detail-h">${config.title}</div>
        <div class="opt-grid">
          ${config.opts.map((o) => {
            const on = o.v === e.opt || (e.kind === "mkp" && MOUSE[e.opt] && MOUSE[e.opt] === MOUSE[o.v]);
            return `<button type="button" class="${cls("opt-tile", on && "is-on")}" ${act("opt", o.v)}>
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${o.d}"/>${o.fill ? `<path class="fill" d="${o.fill}"/>` : ""}</svg>
              <span>${o.label}</span>
            </button>`;
          }).join("")}
        </div>
        ${config.note ? `<div class="opt-note">${config.note}</div>` : ""}
      </div>`;
  }

  // kp / mt / lt — the key picker. kp gets a modifier row, mt a hold row,
  // lt a layer row; all three then pick the key itself from the same grid.
  const q = state.search.trim().toUpperCase();
  let pool;
  let groupNote = "";
  if (q) {
    pool = [];
    PICKER_GROUPS.forEach((g) => g.keys.forEach((k) => {
      if (k.includes(q) || pretty(k).toUpperCase().includes(q) || friendly(k).toUpperCase().includes(q)) pool.push(k);
    }));
  } else {
    const group = PICKER_GROUPS.find((g) => g.label === state.cat) || PICKER_GROUPS[0];
    pool = group.keys;
    groupNote = group.note || "";
  }

  const capSize = (label) => (label.length === 1 && !/[A-Za-z0-9]/.test(label) ? "18px" : label.length <= 2 ? "16px" : label.length <= 4 ? "12.5px" : "10.5px");

  return `${e.kind === "lt" ? `<div style="margin-bottom:16px">
      <div class="detail-h">長く押したとき</div>
      <div class="layerargs">
        ${state.keymap.map((_l, i) => `<button type="button" class="${cls("layerarg", i === e.layerArg && "is-on")}" ${act("layer-arg", String(i))}>
          <span class="n">${i}</span>${esc(state.layerNames[i] || `レイヤー ${i}`)}
        </button>`).join("")}
      </div>
      <div class="opt-note">
        長押しかどうかは <b>0.2秒</b> で決まります。それより早く離すと下のキーが入力されます。
        すばやく打つ場所に置くと、レイヤーに入ったつもりで文字が出てしまうことがあるので、親指のキーなどゆっくり押せる場所に向いています。
      </div>
      <div class="detail-h" style="margin:16px 0 0">短く押したとき</div>
    </div>` : ""}
    ${e.kind === "mt" ? `<div style="margin-bottom:16px">
      <div class="detail-h">長く押したとき</div>
      <div class="chip-row">
        ${HOLDS.map((h) => `<button type="button" class="${cls("chip-btn", h.id === e.hold && "is-on")}" ${act("hold", h.id)}>${h.label}</button>`).join("")}
      </div>
      <div class="detail-h" style="margin:16px 0 0">短く押したとき</div>
    </div>` : ""}
    ${e.kind === "kp" ? `<div style="margin-bottom:14px">
      <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:8px">
        <span class="detail-h" style="margin:0">一緒に押すキー</span>
        <span style="font-size:11.5px;color:var(--ink3)">たとえば Cmd + C のようなショートカットを作れます</span>
      </div>
      <div class="chip-row">
        ${[["ctrl", "Ctrl"], ["shift", "Shift"], ["alt", "Alt / Option"], ["gui", "Cmd / Win"]].map(([id, label]) =>
          `<button type="button" class="${cls("mod-btn", e.mods[id] && "is-on")}" ${act("mod", id)}>
            <span class="mod-box">${svg(ICON.check, 10, 3.4)}</span>${label}
          </button>`).join("")}
      </div>
    </div>` : ""}
    <div class="picker-head">
      <span class="detail-h">${e.kind === "mt" || e.kind === "lt" ? "" : "入力するキー"}</span>
      <div class="search">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--ink3)" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>
        <input type="text" placeholder="キーを探す" value="${esc(state.search)}" data-search data-f="search" />
      </div>
    </div>
    ${q ? "" : `<div class="cats">
      ${PICKER_GROUPS.map((g) => `<button type="button" class="${cls("cat", g.label === state.cat && "is-on")}" ${act("cat", g.label)}>${g.label}</button>`).join("")}
    </div>`}
    ${groupNote ? `<div class="opt-note" style="margin:0 0 10px">${groupNote}</div>` : ""}
    ${pool.length === 0
      ? '<div class="no-hits">見つかりませんでした。別の言葉で探してみてください。</div>'
      : `<div class="keygrid" data-scroll="keygrid">
          ${pool.map((k) => {
            const label = pretty(k);
            return `<button type="button" class="${cls("keycap", k === e.keyName && "is-on")}" style="font-size:${capSize(label)}" title="${esc(friendly(k))}" ${act("pick-key", k)}>${esc(label)}</button>`;
          }).join("")}
        </div>`}`;
}

// --- Render: combo ----------------------------------------------------------

function renderComboPanel() {
  if (!state.combos && state.comboRuntime) {
    // Connected to firmware that holds its own combos, but nothing read yet
    // -- only reachable when a read failed, since connect() loads them.
    return `<section class="card card-pad glass">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
          <span class="group-icon">${svg(ICON.combo, 16, 1.9)}</span>
          <span class="group-title">コンボ</span>
          <span class="card-note">同時に押すと別のキーとして働きます</span>
        </div>
        ${state.comboError ? `<div class="notice" style="border-color:var(--danger)"><span style="color:var(--danger)">${esc(state.comboError)}</span></div>` : ""}
        <div style="display:flex;align-items:center;gap:10px;margin-top:14px">
          <button type="button" class="btn btn-accent" ${act("combo-device-reload")} ${state.comboBusy ? "disabled" : ""}>
            ${svg(ICON.reset, 15, 1.9)}キーボードから読み込む
          </button>
        </div>
      </section>`;
  }
  if (!state.combos) {
    return `<section class="card card-pad glass">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
          <span class="group-icon">${svg(ICON.combo, 16, 1.9)}</span>
          <span class="group-title">コンボ</span>
          <span class="card-note">同時に押すと別のキーとして働きます</span>
        </div>
        ${/* Reaching here with a keyboard attached means its firmware answered
              GET_COMBO_META with nothing, so the file really is the only way
              in. Without one we cannot know that yet, and saying so flatly
              was wrong from the moment runtime combos shipped. */ ""}
        ${state.client ? `<div class="notice">${svg(ICON.warn, 15, 2)}<span>
          このキーボードのファームウェアは、<b>コンボをその場で書き換えられません</b>。
          コンボは <code>config/keymap.keymap</code> に入っているので、このファイルを書き換えてファームウェアを作り直します。
          ${canWriteKeymapInPlace() ? "" : `<br>GitHub のご自分のリポジトリから
          <code>config/keymap.keymap</code> をダウンロードして、ここで読み込んでください。`}
        </span></div>` : `<div class="notice">${svg(ICON.bolt, 15, 2)}<span>
          キーボードをつなぐと、<b>コンボをその場で書き換えられるか</b>を確認します。
          対応したファームウェアなら、ファームウェアを作り直さずに編集できます。
          <br>つながずに編集したいときや、対応していないファームウェアのときは、コンボが入っている
          <code>config/keymap.keymap</code>${canWriteKeymapInPlace() ? "" : "（GitHub のご自分のリポジトリにあります）"}を読み込んでください。
        </span></div>`}
        ${state.comboError ? `<div class="notice" style="margin-top:10px;border-color:var(--danger)"><span style="color:var(--danger)">${esc(state.comboError)}</span></div>` : ""}
        <div style="display:flex;align-items:center;gap:10px;margin-top:14px">
          <button type="button" class="btn btn-accent" ${act("combo-pick")} ${state.comboBusy ? "disabled" : ""}>
            ${svg(ICON.cards, 15, 1.9)}keymap.keymap を読み込む
          </button>
          ${canWriteKeymapInPlace() && keymapPath() ? `<span class="card-note" style="word-break:break-all">前回: ${esc(keymapPath())}</span>` : ""}
        </div>
      </section>`;
  }

  const layerCombos = combosOnLayer(state.layer);
  const sel = state.combos.find((c) => c.uid === state.comboSel) || null;
  // A combo position is often &trans on the layer the combo belongs to, and
  // "▽" tells nobody which key to press. Fall through the way the keyboard
  // does and show what the key actually does at rest.
  const keyLabel = (i) => {
    for (let l = state.layer; l >= 0; l--) {
      const binding = state.keymap[l]?.bindings[i];
      if (binding && binding !== "&trans") return describe(binding).main;
    }
    return describe(state.keymap[0].bindings[i]).main;
  };
  const dirty = comboChangeCount();

  const outLabel = (b) => {
    const d = describe(b);
    // A macro's number means nothing on its own: "1" in the output column
    // would read as the key 1.
    if (d.tag === "マクロ") return d.tag + d.main;
    return (d.tag && d.style === "key" ? d.tag + "+" : "") + d.main;
  };
  const pool = (PICKER_GROUPS.find((g) => g.label === state.cat) || PICKER_GROUPS[0]).keys;
  const curOut = sel ? sel.bindings.replace(/^&kp\s+/, "") : "";

  return `<section class="card card-pad glass" style="padding-bottom:18px">
      ${state.comboLive ? `<div class="notice">${svg(ICON.bolt, 15, 2)}<span>
        このキーボードは<b>コンボをその場で書き換えられます</b>。ビルドは要りません。
        空きは ${state.comboRuntime.slots} 件、1つのコンボに使えるキーは ${state.comboRuntime.maxKeys} つまでです。
        <br>ファームウェアに焼き込まれているコンボ（Bluetooth の消去など）はここには出ません。消えることもありません。
      </span></div>` : `<div class="notice">${svg(ICON.bolt, 15, 2)}<span>
        コンボは<b>キーボードに送れません</b>（ファームウェアに焼き込まれているためです）。
        ここでの変更は <code>keymap.keymap</code> に書き出したあと、
        <b>ビルドして書き込む</b>と反映されます。下の「キーボードに保存」は関係ありません。
      </span></div>`}

      <div class="combo-head" style="margin-top:14px">
        <span class="t">レイヤー ${state.layer} のコンボ</span>
        <span class="card-note">${layerCombos.length} 件 / ${state.comboLive ? `キーボード全体で ${state.combos.length} / ${state.comboRuntime.slots} 件` : `ファイル全体で ${state.combos.length} 件`}</span>
        <button type="button" class="btn btn-dark" ${act("combo-add")}>${svg(ICON.plus, 14, 2.2)}新しいコンボ</button>
      </div>

      <div class="combo-table">
        <div class="combo-grid combo-th">
          <span>No.</span><span>同時に押すキー</span><span>押したときに入力されるキー</span><span>同時押しの時間</span><span></span>
        </div>
        ${layerCombos.length === 0
          ? '<div class="combo-empty">このレイヤーにはまだコンボがありません</div>'
          : layerCombos.map((c, ci) => `<button type="button" class="${cls("combo-grid", "combo-row", sel && c.uid === sel.uid && "is-on")}" ${act("combo-sel", String(c.uid))}>
              <span class="combo-n">${ci + 1}</span>
              <span class="combo-keys">
                ${c.keyPositions.map((k, j) => `${j > 0 ? '<span class="combo-plus">+</span>' : ""}<span class="combo-cap">${esc(keyLabel(k))}</span>`).join("")}
                ${c.keyPositions.length < 2 ? '<span class="combo-warn">キーを2つ以上選んでください</span>' : ""}
                ${c.layers === null ? '<span class="combo-warn" style="color:var(--ink3)">すべてのレイヤー</span>' : ""}
              </span>
              <span class="combo-out">${svg(ICON.arrow, 14, 2, 'style="color:var(--mute);flex:0 0 auto"')}<span class="v">${esc(outLabel(c.bindings))}</span></span>
              <span class="combo-term">${c.timeoutMs === null ? `${COMBO_DEFAULT_TIMEOUT_MS} ms（既定）` : `${c.timeoutMs} ms`}</span>
              <span style="display:flex;justify-content:center">${comboChanged(c) ? '<span class="dot"></span>' : ""}</span>
            </button>`).join("")}
      </div>

      ${sel ? `<div class="combo-edit">
        <div class="combo-panel p1">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="detail-h" style="margin:0">同時に押すキー</span>
          </div>
          <div class="combo-sel-keys">
            ${sel.keyPositions.map((k, j) => `${j > 0 ? '<span style="color:var(--ink3);font-size:15px">+</span>' : ""}<span class="combo-sel-cap">${esc(keyLabel(k))}</span>`).join("")}
            ${sel.keyPositions.length < 2 ? '<span class="combo-sel-cap is-empty">?</span>' : ""}
          </div>
          <div class="combo-hint">上のキーボードでキーをクリックすると、追加 / 外せます（2つ以上）</div>
          ${sel.extra && sel.extra.length
            ? `<div class="combo-hint" style="color:var(--accent-ink)">このコンボには、この画面では編集できない設定があります（${esc(sel.extra.map((p) => p.name).join(", "))}）。書き出してもそのまま残ります。</div>`
            : ""}
        </div>
        <div class="combo-panel p2">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            <span class="detail-h" style="margin:0">押したときに入力されるキー</span>
            <span class="card-note" style="color:var(--ink2)">${esc(sentence(sel.bindings))}</span>
          </div>
          ${state.macroRuntime ? `<div class="cats" style="margin-bottom:6px">
            <span class="card-note" style="margin-right:4px">マクロを出す:</span>
            ${state.macros ? state.macros.map((m, i) => `<button type="button" class="${cls("cat", sel.bindings === `&zen_macro ${i}` && "is-on")}" ${act("combo-out-macro", String(i))} ${m.steps.length ? "" : "disabled"} title="${m.steps.length ? `${m.steps.length} ステップ` : "空のマクロです"}">
              マクロ${i + 1}
            </button>`).join("") : ""}
          </div>` : ""}
          <div class="cats">
            ${PICKER_GROUPS.map((g) => `<button type="button" class="${cls("cat", g.label === state.cat && "is-on")}" ${act("cat", g.label)} style="padding:4px 9px;font-size:11.5px">${g.label}</button>`).join("")}
          </div>
          <div class="combo-pick" data-scroll="combo-pick">
            ${pool.map((k) => {
              const label = pretty(k);
              const size = label.length <= 2 ? "14px" : label.length <= 4 ? "11.5px" : "10px";
              return `<button type="button" class="${cls("keycap", k === curOut && "is-on")}" style="font-size:${size}" title="${esc(friendly(k))}" ${act("combo-out", k)}>${esc(label)}</button>`;
            }).join("")}
          </div>
        </div>
        <div class="combo-panel p3">
          <span class="detail-h" style="margin:0">同時押しとみなす時間</span>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">${sliderHtml("comboTerm", sel.timeoutMs ?? COMBO_DEFAULT_TIMEOUT_MS)}</div>
          <span class="combo-hint" style="margin:0">短いほど誤爆しにくく、長いほど同時押しが成功しやすくなります</span>
          <button type="button" class="btn-danger-plain" style="align-self:flex-start;margin-top:auto" ${act("combo-delete")}>${svg(ICON.trash, 13)}このコンボを削除</button>
        </div>
      </div>` : ""}

      ${state.comboLive || canWriteKeymapInPlace() ? "" : `<div class="combo-hint" style="margin-top:14px">
        読み込んだ時点の内容をもとに書き出します。読み込んだあとに GitHub 側で
        <code>config/keymap.keymap</code> を編集した場合は、読み込み直してください。
      </div>`}

      ${state.comboLive ? `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line-soft)">
        <div style="flex:1;min-width:200px">
          <div style="font-size:13px;font-weight:650">${dirty ? `${dirty} 件の変更が未保存です` : "キーボードの中身と同じです"}</div>
          <div class="card-note">保存するまで、電源を切ると元に戻ります</div>
        </div>
        <button type="button" class="btn-danger-plain" ${act("wipe-ask", "combo")} ${state.comboBusy ? "disabled" : ""}>${svg(ICON.trash, 13)}すべて消す</button>
        <button type="button" class="btn" ${act("combo-device-reload")} ${state.comboBusy ? "disabled" : ""}>${svg(ICON.reset, 13)}読み直す</button>
        <button type="button" class="${cls("btn", dirty && "btn-accent")}" ${act("combo-save")} ${state.comboBusy || !dirty ? "disabled" : ""}>
          ${svg(ICON.bolt, 15, 1.9)}コンボを保存
        </button>
      </div>` : `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line-soft)">
        <div style="flex:1;min-width:200px">
          <div style="font-size:13px;font-weight:650">${dirty ? `${dirty} 件の変更が未書き出しです` : "読み込んだ内容と同じです"}</div>
          <div class="card-note" style="word-break:break-all">${esc(state.comboFile || "")}</div>
        </div>
        ${canWriteKeymapInPlace()
          ? `<button type="button" class="btn" ${act("combo-reload")} ${state.comboBusy ? "disabled" : ""}>${svg(ICON.reset, 13)}読み直す</button>`
          : ""}
        <button type="button" class="btn" ${act("combo-pick")} ${state.comboBusy ? "disabled" : ""}>別のファイル</button>
        <button type="button" class="${cls("btn", dirty && "btn-accent")}" ${act("combo-save")} ${state.comboBusy || !dirty ? "disabled" : ""}>
          ${svg(ICON.download, 15, 1.9)}${canWriteKeymapInPlace() ? "keymap.keymap に書き出す" : "keymap.keymap をダウンロード"}
        </button>
      </div>`}
    </section>`;
}


// --- Render: macro ----------------------------------------------------------

function renderMacroPanel() {
  const meta = state.macroRuntime;
  if (!meta || !state.macros) {
    return `<section class="card card-pad glass">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
        <span class="group-icon">${svg(ICON.bolt, 16, 1.9)}</span>
        <span class="group-title">マクロ</span>
      </div>
      <button type="button" class="btn btn-accent" ${act("macro-reload")} ${state.macroBusy ? "disabled" : ""}>
        ${svg(ICON.reset, 15, 1.9)}キーボードから読み込む
      </button>
    </section>`;
  }

  const macro = state.macros[state.macroSel] ?? { steps: [] };
  const dirty = macroChangeCount();
  const pool = (PICKER_GROUPS.find((g) => g.label === state.cat) || PICKER_GROUPS[0]).keys;
  const held = macroHeld(macro.steps);
  const sendable = macrosSendable();

  return `<section class="card card-pad glass" style="padding-bottom:18px">
    <div class="notice">${svg(ICON.bolt, 15, 2)}<span>
      マクロは<b>キーを順番に送る</b>しくみです。マクロ自体には押すキーがないので、呼び出すものを決めます。
      キー配置の画面でキーの役割を「マクロを実行」にするか、コンボの出力に「マクロ1」などを選んでください。
      <br>1つのマクロに入れられるのは ${meta.maxSteps} ステップまで、マクロは ${meta.slots} 本までです。
    </span></div>

    <div class="combo-head" style="margin-top:20px">
      <span class="t">どのマクロを編集しますか</span>
    </div>
    <div class="layer-row" style="margin:12px 0 16px">
      <span class="layer-row-label">マクロ</span>
      ${state.macros.map((m, i) => {
        const on = i === state.macroSel;
        const empty = m.steps.length === 0;
        return `<button type="button" class="${cls("layer-chip", on && "is-on")}" ${act("macro-sel", String(i))} title="マクロ ${i + 1}">
          <span class="${cls("layer-num", empty && !on && "is-empty")}">${i + 1}</span>
          <span class="${cls("layer-name", empty && "is-unnamed")}">${empty ? "空き" : `${m.steps.length} ステップ`}</span>
        </button>`;
      }).join("")}
    </div>

    <div class="combo-table">
      <div class="combo-grid combo-th" style="grid-template-columns:40px 110px 1fr 90px">
        <span>No.</span><span>動作</span><span>キー / 時間</span><span></span>
      </div>
      ${macro.steps.length === 0
        ? '<div class="combo-empty">まだ何も入っていません。下から登録してください</div>'
        : macro.steps.map((step, i) => `<div class="combo-grid combo-row" style="grid-template-columns:40px 110px 1fr 90px">
            <span class="combo-n">${i + 1}</span>
            <span>${MACRO_OP_LABEL[step.op] ?? step.op}</span>
            <span class="combo-keys"><span class="combo-cap">${esc(macroStepLabel(step))}</span></span>
            <span style="display:flex;gap:4px;justify-content:flex-end">
              <button type="button" class="btn-plain" style="padding:6px 8px" ${act("macro-up", String(i))} ${i === 0 ? "disabled" : ""} title="1つ上へ">${svg(ICON.up, 12)}</button>
              <button type="button" class="btn-danger-plain" style="padding:2px 7px" ${act("macro-del", String(i))}>${svg(ICON.trash, 12)}</button>
            </span>
          </div>`).join("")}
    </div>

    ${held > 0 ? `<div class="notice" style="margin-top:12px;border-color:var(--danger)"><span style="color:var(--danger)">
      押したままのキーが ${held} つ、離されていません。このままでは保存できません。
      キーボードがそのキーを押しっぱなしにしてしまうためです。
    </span></div>` : ""}

    <div class="combo-edit" style="margin-top:14px">
      <div class="combo-panel p1">
        <div class="detail-h">文字をまとめて入れる</div>
        <div class="field-row">
          <input id="macro-text" type="text" placeholder="hello" maxlength="${meta.maxSteps}" />
          <button type="button" class="btn-dark" ${act("macro-text")}>登録</button>
        </div>
        <div class="combo-hint">英数字と記号を1文字ずつ「押して離す」に変えます</div>

        <div class="detail-h" style="margin-top:14px">待つ</div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
          ${[100, 250, 500, 1000].map((ms) => `<button type="button" class="btn" ${act("macro-wait", String(ms))}>${ms} ms</button>`).join("")}
        </div>
        <div class="combo-hint">直前のステップのあとに、その時間だけ待ちます</div>
      </div>

      <div class="combo-panel p2" style="grid-column:span 2">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span class="detail-h" style="margin:0">キーを登録</span>
          <span class="card-note" style="color:var(--ink2)">${MACRO_OP_LABEL[state.macroOp ?? 0]}</span>
        </div>
        <div class="cats">
          ${[0, 1, 2].map((op) => `<button type="button" class="${cls("cat", (state.macroOp ?? 0) === op && "is-on")}" ${act("macro-op", String(op))}>${MACRO_OP_LABEL[op]}</button>`).join("")}
        </div>
        <div class="combo-hint" style="margin-top:6px">
          ${(state.macroOp ?? 0) === 0
            ? "ふつうの打鍵です。1文字入ります"
            : (state.macroOp ?? 0) === 1
              ? "シフトなどを押したままにします。あとで必ず「離す」を登録してください"
              : "「押したまま」にしたキーを離します"}
        </div>
        <div class="cats" style="margin-top:8px">
          ${PICKER_GROUPS.map((g) => `<button type="button" class="${cls("cat", g.label === state.cat && "is-on")}" ${act("cat", g.label)} style="padding:4px 9px;font-size:11.5px">${g.label}</button>`).join("")}
        </div>
        <div class="combo-pick" data-scroll="macro-pick">
          ${pool.map((k) => {
            const label = pretty(k);
            const size = label.length <= 2 ? "14px" : label.length <= 4 ? "11.5px" : "10px";
            return `<button type="button" class="keycap" style="font-size:${size}" title="${esc(friendly(k))}" ${act("macro-key", k)}>${esc(label)}</button>`;
          }).join("")}
        </div>
      </div>
    </div>

    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--line-soft)">
      <div style="flex:1;min-width:200px">
        <div style="font-size:13px;font-weight:650">${!sendable
          ? "離されていないキーがあるので保存できません"
          : dirty ? `${dirty} 本のマクロが未保存です` : "キーボードの中身と同じです"}</div>
        <div class="card-note">保存するまで、電源を切ると元に戻ります</div>
      </div>
      <button type="button" class="btn-danger-plain" ${act("wipe-ask", "macro")} ${state.macroBusy ? "disabled" : ""}>${svg(ICON.trash, 13)}すべて消す</button>
      <button type="button" class="btn" ${act("macro-reload")} ${state.macroBusy ? "disabled" : ""}>${svg(ICON.reset, 13)}読み直す</button>
      <button type="button" class="${cls("btn", dirty && sendable && "btn-accent")}" ${act("macro-save")} ${state.macroBusy || !dirty || !sendable ? "disabled" : ""}>
        ${svg(ICON.bolt, 15, 1.9)}マクロを保存
      </button>
    </div>
  </section>`;
}

// --- Render: pointer --------------------------------------------------------

function renderPointer() {
  const d = state.pointer;
  const sd = state.savedPointer;
  const dirty = (k) => d[k] !== sd[k];
  const noDevice = !state.client;

  const groupHead = (iconPath, title, sub, extra = "") =>
    `<div class="group-head"><span class="group-icon">${svg(iconPath, 16, 1.9)}</span>
      <span class="group-title">${title}</span><span class="group-sub">${sub}</span>${extra}</div>`;

  const angleDial = `<svg viewBox="0 0 64 64" width="52" height="52" style="flex:0 0 auto">
      <circle cx="32" cy="32" r="27" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>
      <line x1="32" y1="5" x2="32" y2="59" stroke="var(--line-strong)" stroke-width="1.5" stroke-dasharray="3 3"/>
      <g transform="rotate(${d.angle} 32 32)">
        <line x1="32" y1="47" x2="32" y2="13" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
        <path d="M25 20l7-8 7 8" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>`;

  return `<div class="stack">
      ${noDevice ? `<div class="notice">${svg(ICON.warn, 15, 2)}<span>キーボードがつながっていないため、ここでの変更は<b>この画面の中だけ</b>です。つなぐと、キーボードに入っている設定を読み込みます。</span></div>` : ""}

      <div class="group glass">
        ${groupHead(ICON.pointer, "ポインター", "画面の矢印の動き",
          `<button type="button" class="btn" ${act("pointer-reset")}>${svg(ICON.reset, 13)}はじめの設定に戻す</button>`)}
        ${settingRow({
          title: "ポインターの速さ", desc: "ボールを転がしたときに、画面の矢印が動く速さ",
          dirty: dirty("pointerSpeed"), first: true, control: sliderHtml("pointerSpeed", d.pointerSpeed),
        })}
        ${settingRow({
          title: "トラックボールの向き",
          desc: "キーボードを斜めに置いたとき、ボールの「上」を画面の上に合わせます。図のオレンジがボールの上、点線が画面の上です"
            + (angleSupported() ? "" : '<br><span style="color:var(--accent-ink)">※ キーボードのファームウェアが古いため、この設定は使えません</span>'),
          dirty: dirty("angle"), disabled: !angleSupported(),
          control: angleDial + sliderHtml("angle", d.angle),
        })}
        ${settingRow({
          title: "左右を反対にする", dirty: dirty("invertX"),
          desc: d.invertX ? "現在の設定：ボールを右へ → 矢印は左へ" : "現在の設定：ボールを右へ → 矢印も右へ",
          control: switchHtml(d.invertX, "toggle-invertX"),
        })}
        ${settingRow({
          title: "上下を反対にする", dirty: dirty("invertY"),
          desc: d.invertY ? "現在の設定：ボールを上へ → 矢印は下へ" : "現在の設定：ボールを上へ → 矢印も上へ",
          control: switchHtml(d.invertY, "toggle-invertY"),
        })}
      </div>

      <div class="group glass">
        ${groupHead(ICON.scroll, "スクロール", "ページを上下に動かすとき")}
        ${settingRow({
          title: "スクロールの速さ", desc: "スクロール中にボールを転がしたときの、ページの動く速さ",
          dirty: dirty("scrollSpeed"), first: true, control: sliderHtml("scrollSpeed", d.scrollSpeed),
        })}
        ${settingRow({
          title: "スクロールを逆向きにする", dirty: dirty("invertScroll"),
          desc: d.invertScroll ? "現在の設定：ボールを下へ → ページは上へ" : "現在の設定：ボールを下へ → ページも下へ",
          control: switchHtml(d.invertScroll, "toggle-invertScroll"),
        })}
        ${settingRow({
          title: "慣性スクロール", dirty: dirty("inertia") || dirty("glide"), disabled: !FEATURES.inertia,
          desc: FEATURES.inertia ? "" : '<span style="color:var(--accent-ink)">※ トラックパッド搭載版のための設定です。トラックボールはボール自体が惰性で回るので使いません</span>',
          control: switchHtml(d.inertia, "toggle-inertia")
            + `<div class="${cls("sub-ctl", !d.inertia && "is-off")}">${sliderHtml("glide", d.glide)}</div>`,
        })}
      </div>

      <div class="group glass">
        ${groupHead(ICON.auto, "オートマウス", "マウス用レイヤーへの自動切り替え")}
        ${settingRow({
          title: "自動で切り替える", dirty: dirty("autoMouse"), first: true, disabled: !autoMouseSupported(),
          desc: "ボールを動かしている間だけ、マウス用のレイヤーに切り替えます。クリック用のキーをすぐ押せます"
            + (autoMouseSupported() ? "" : '<br><span style="color:var(--accent-ink)">※ キーボードのファームウェアが古いため、この設定は使えません</span>'),
          control: switchHtml(d.autoMouse, "toggle-autoMouse") + `<span class="switch-state">${d.autoMouse ? "オン" : "オフ"}</span>`,
        })}
        <div class="${cls("rows-dep", (!d.autoMouse || !autoMouseSupported()) && "is-off")}">
          ${settingRow({
            title: "キー入力の直後は切り替えない", desc: "文字を打っている最中に手が触れて切り替わるのを防ぐ時間",
            dirty: dirty("amAfter"), control: sliderHtml("amAfter", d.amAfter),
          })}
          ${settingRow({
            title: "止めてから戻るまで", desc: "ボールを止めてから、ふだんのレイヤーに戻るまでの時間",
            dirty: dirty("amBack"), control: sliderHtml("amBack", d.amBack),
          })}
        </div>
      </div>
    </div>`;
}

// --- Render: bluetooth ------------------------------------------------------

function renderBluetooth() {
  const table = state.bleProfiles;

  // No profile table means the keyboard cannot tell us -- old firmware, or a
  // peripheral. Say which rather than drawing five rows of guesses.
  if (!table) {
    const why = !state.client
      ? "キーボードをつなぐと、登録されている機器が表示されます。"
      : state.status && state.status.role === "peripheral"
        ? `${sideLabel(thisSide())}側には接続先の登録がありません。${sideLabel(thisSide() === "left" ? "right" : "left")}側をつないでください。`
        : "このキーボードのファームウェアは、接続先の読み取りに対応していません。ファームウェアを更新してください。";
    return `<div class="stack">
        <section class="card bt-main glass">
          <div class="card-head">
            <span class="group-icon">${svg(ICON.bt, 16, 1.9)}</span>
            <span class="group-title">接続先のチャンネル</span>
          </div>
          <div class="notice">${svg(ICON.warn, 15, 2)}<span>${esc(why)}</span></div>
        </section>
      </div>`;
  }

  const bonded = table.profiles.filter((p) => p.bonded).length;
  const busy = state.btBusy ? "disabled" : "";

  const rows = table.profiles.map((p) => {
    const isActive = p.index === table.activeIndex;
    let status;
    if (isActive && p.connected) status = "この機器につながっています";
    else if (isActive && p.bonded) status = "最後に使ったチャンネル・未接続";
    else if (isActive) status = "登録待ちです。つなぎたい機器のBluetooth設定で「ZEN」を選んでください";
    else if (p.connected) status = "登録済み・接続中";
    else if (p.bonded) status = "登録済み";
    else status = "まだ登録されていません";

    return `<div class="${cls("bt-row", isActive && "is-active", !p.bonded && "is-free")}">
        <span class="bt-num">${p.index + 1}</span>
        <div style="flex:1;min-width:0">
          <div class="bt-title">${p.bonded ? `チャンネル ${p.index + 1}` : "空き"}</div>
          <div class="bt-status">${esc(status)}</div>
        </div>
        ${p.bonded ? `<button type="button" class="icon-only" ${act("bt-clear", String(p.index))} ${busy} title="登録を消す" aria-label="登録を消す">${svg(ICON.trash, 15, 1.7)}</button>` : ""}
        ${!isActive ? `<button type="button" class="btn-ring" ${act("bt-select", String(p.index))} ${busy}>
          ${svg(p.bonded ? ICON.out : ICON.plus, 13, 1.8)}${p.bonded ? "切り替える" : "登録する"}
        </button>` : ""}
        ${isActive && p.connected ? `<button type="button" class="btn-ring" ${act("bt-disconnect", String(p.index))} ${busy}>切断する</button>` : ""}
        ${isActive ? '<span class="bt-badge"><i></i>使用中</span>' : ""}
      </div>`;
  }).join("");

  return `<div class="stack">
      <div class="bt-wrap">
        <section class="card bt-main glass">
          <div class="card-head">
            <span class="group-icon">${svg(ICON.bt, 16, 1.9)}</span>
            <span class="group-title">接続先のチャンネル</span>
            <span class="card-note">${table.count}つのうち ${bonded} つ登録済み</span>
          </div>
          <div class="bt-list">${rows}</div>
          <div class="bt-foot">キーボードの「接続先」キー（例：レイヤー3の BT1〜${table.count}）でも切り替えられます。番号はここの表示と同じです。</div>
        </section>
        <aside class="bt-side">
          <div class="bt-aside">
            <span class="lead">${svg(ICON.bolt, 14)}ここでの操作はすぐキーボードに反映されます。「キーボードに保存」は不要です。</span>
            <button type="button" class="btn-danger" ${act("bt-clear-all")} ${bonded === 0 || state.btBusy ? "disabled" : ""}>${svg(ICON.trash, 13)}すべての登録を消す</button>
          </div>
        </aside>
      </div>
      ${state.btConfirm ? renderBtConfirm(bonded) : ""}
    </div>`;
}

// --- Render: keyboard colours -----------------------------------------------

// A white PCB, which is what sits behind every acrylic swatch.
const BOARD_LUM = 0.9;

/** How light an acrylic swatch really looks: the tint over the board, at the
 *  strength the swatch draws it. The tint's own brightness is no guide -- it
 *  would call クリア black. */
function acrylLum(tint) {
  if (tint === "NONE") return BOARD_LUM;
  const lum = hexLum(tint);
  const a = lum < 0.25 ? 0.5 : 0.38;
  return lum * a + BOARD_LUM * (1 - a);
}

/** The line around a swatch. Only colours that would otherwise dissolve into
 *  the panel get one -- near-white against the light theme, near-black against
 *  the dark one -- and every acrylic swatch, which is a picture and so has no
 *  edge of its own. */
function swatchEdge(hex, acryl) {
  const PALE = "inset 0 0 0 1px rgba(21,27,43,.10)";
  if (acryl) return PALE;
  const lum = hexLum(hex);
  if (lum > 0.86) return PALE;
  if (lum < 0.06) return "inset 0 0 0 1px rgba(255,255,255,.10)";
  return "";
}

/** The tick marking the chosen swatch.
 *  Drawn into every swatch and revealed by .is-on, so moving the mark stays a
 *  class toggle -- which is what the live picker drag needs it to be. */
function swatchMark(lum, size) {
  const ink = lum > 0.62 ? "#151B2B" : "#FFFFFF";
  return `<svg class="sw-mark" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${ink}"
      stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>`;
}

/** One row of colour choices: the twelve, the current colour when it is not
 *  one of them, the picker button, and the readout.
 *
 *  @p acryl draws each swatch as the board seen through that tint instead of
 *  as a flat colour, and @p label is what the readout says -- a tint has a
 *  name worth more than its hex ("クリア" has no hex at all). */
function swatchRow(list, current, action, pickAction, { acryl = false, label = current } = {}) {
  const norm = (v) => (v || "").toUpperCase();
  const paint = acryl ? (v) => acrylSwatch(v) : (v) => v;
  const swatch = (name, c, extra) => {
    const edge = swatchEdge(c, acryl);
    return `<button type="button" class="${cls("sw", extra, norm(c) === norm(current) && "is-on")}"
      style="background:${paint(c)}${edge ? `;box-shadow:${edge}` : ""}" title="${esc(name)}"
      ${act(action, c)}>${swatchMark(acryl ? acrylLum(c) : hexLum(c), 14)}</button>`;
  };
  return `<div class="sw-row" data-row="${pickAction}"${acryl ? ' data-acryl=""' : ""}>
      ${list.map(([name, c]) => swatch(name, c)).join("")}
      ${list.some(([, c]) => norm(c) === norm(current)) ? "" : swatch("いま選んでいる色", current, "sw-cur")}
      <button type="button" class="sw-pick" title="ほかの色を選ぶ" ${act("pick-open", pickAction)}></button>
      <span class="sw-hex">${esc(label)}</span>
      ${state.pick === pickAction ? renderPicker(pickAction, pickTargetHex()) : ""}
    </div>`;
}

/** An acrylic swatch: a scrap of the board, the glass, the tint, and a
 *  highlight across the top so it reads as a piece of sheet rather than a
 *  circle of colour. */
function acrylSwatch(tint) {
  const { mat } = plateOf(state.look);
  const strong = tint !== "NONE" && hexLum(tint) < 0.25;
  const a = tint === "NONE" ? "rgba(255,255,255,0)" : `color-mix(in srgb, ${tint} ${strong ? 50 : 38}%, transparent)`;
  return [
    "linear-gradient(135deg, rgba(255,255,255,.32), rgba(255,255,255,0) 60%)",
    `linear-gradient(${a}, ${a})`,
    mat === "frost" ? FROST_GLASS : CLEAR_GLASS,
    "url(assets/pcb-right.png) 30% 40% / 260% auto",
  ].join(", ");
}

function colorRow({ title, desc, first, control }) {
  return `<div class="${cls("color-row", first && "first")}">
      <div class="color-label"><div class="t">${esc(title)}</div><div class="s">${esc(desc)}</div></div>
      <div class="color-ctl">${control}</div>
    </div>`;
}

/** The 配色を提案 card: a mood, a button, and one step of undo. */
function renderRecommend() {
  const season = seasonNow();
  const moods = [
    ["any", "おまかせ"],
    ["season", `季節（${MOODS[season].label}）`],
    ["trend", MOODS.trend.label],
    ["calm", MOODS.calm.label],
  ];
  return `<section class="card glass rec-card">
      <span class="rec-title">おすすめ配色</span>
      <div class="seg-pill">
        ${moods.map(([id, label]) => `<button type="button" class="${cls(state.recMood === id && "is-on")}"
          ${act("rec-mood", id)}>${esc(label)}</button>`).join("")}
      </div>
      <div class="rec-acts">
        <button type="button" class="btn-sm" ${act("rec-undo")} ${state.recUndo.length ? "" : "disabled"}>ひとつ戻す</button>
        <button type="button" class="btn btn-accent rec-go" ${act("rec-suggest")}>${svg(ICON.shuffle, 15)}配色を提案</button>
      </div>
    </section>`;
}

function renderColor() {
  const L = state.look;
  const painted = Object.keys(L.paint).length;
  const { acryl, plate, tint } = plateOf(L);

  const models = Object.entries(MODELS).map(([id, m]) => `
    <button type="button" class="${cls("model-card", L.model === id && "is-on")}" ${act("look-model", id)}>
      <span class="model-art" style="background:${m.body};border-color:${m.bumper}">
        ${Array.from({ length: 8 }, (_, i) => `<span style="background:${i === 6 ? ARROW_CAP : m.cap}"></span>`).join("")}
      </span>
      <span class="l">${m.label}</span>
    </button>`).join("");

  const mats = [["solid", "カラー"], ["clear", "透明アクリル"], ["frost", "半透明アクリル"]];
  const plateControl = `<div class="seg-pill" style="margin-bottom:12px">
      ${mats.map(([id, label]) => `<button type="button" class="${cls(L.mat === id && "is-on")}"
        ${act("look-mat", id)}>${esc(label)}</button>`).join("")}
    </div>
    ${acryl
      ? swatchRow(ACRYLS, tint, "look-tint", "look-plate", { acryl: true, label: tintName(tint) })
      : swatchRow(PLATES, plate, "look-plate", "look-plate")}`;

  return `${renderRecommend()}
    <section class="card glass" style="padding:16px 20px 6px">
      <div class="card-head" style="padding-bottom:10px;margin-bottom:0">
        <span class="card-title" style="font-size:15px">あなたの ZEN に合わせる</span>
        <span class="pop-tag">このパソコンに保存</span>
        <span style="margin-left:auto;display:flex;align-items:center;gap:10px">
          <span style="font-size:12.5px;color:var(--ink2)">キー設定の画面にも反映する</span>
          ${switchHtml(L.reflect, "toggle-look-reflect")}
        </span>
      </div>
      ${colorRow({
        title: "モデル", first: true,
        desc: "選ぶと、各パーツがそのモデルの標準色になります",
        control: `<div class="model-grid">${models}</div>`,
      })}
      ${colorRow({
        title: "トッププレート", desc: "キーのまわりの天板。アクリルは基板が透けて見えます",
        control: plateControl,
      })}
      ${colorRow({
        title: "バンパー", desc: "外周のバンパーの色",
        control: swatchRow(BUMPERS, L.bumper, "look-bumper", "look-bumper"),
      })}
      ${colorRow({
        title: "トラックボール", desc: "交換したボールの色に合わせられます",
        control: swatchRow(BALLS, L.ball, "look-ball", "look-ball"),
      })}
      ${colorRow({
        title: "キーキャップ（全体）", desc: "すべてのキーの基本の色",
        control: swatchRow(CAPS, L.cap, "look-cap", "look-cap"),
      })}
      ${colorRow({
        title: "キーキャップ（個別）",
        desc: "色を選んで、上のキーをクリックすると塗れます。もう一度クリックで元に戻ります",
        control: swatchRow(BRUSHES, L.brush, "look-brush", "look-brush") + `
          <div class="paint-row">
            <span class="n">塗ったキー：<b>${painted}</b> 個</span>
            <button type="button" style="margin-left:8px" ${act("look-arrows")}>矢印キーを初期色に</button>
            <button type="button" ${act("look-clear")}>塗った色をすべて戻す</button>
          </div>`,
      })}
    </section>`;
}

// --- Render: save bar -------------------------------------------------------

function renderSaveBar(counts) {
  const connected = !!state.client;
  const dirty = counts.key + counts.pointer > 0;
  const reached = !connected ? (dirty ? 1 : 0) : (dirty ? 2 : 3);
  const allDone = reached === 3;

  const stepDefs = [
    { label: "この画面", d: ICON.edit },
    { label: "キーボードで試す", d: ICON.bolt },
    { label: "キーボードに保存", d: ICON.keyboard },
  ];
  const steps = stepDefs.map((st, i) => {
    const done = i < reached;
    const pending = connected && dirty && i === 2;
    const markClass = cls(
      "step-mark",
      done && (allDone ? (i === 2 ? "is-ok" : "is-done") : i === reached - 1 ? "is-cur" : "is-past"),
      !done && pending && "is-pending",
    );
    const line = i > 0
      ? `<span class="${cls("step-line", i < reached && (allDone ? "is-ok" : "is-done"))}"></span>`
      : "";
    return `${line}<div class="step" title="${st.label}">
        <span class="${markClass}">${svg(allDone && i === 2 ? ICON.check : st.d, 15)}</span>
        <span class="${cls("step-label", (done || pending) && "is-lit")}">${st.label}</span>
      </div>`;
  }).join("");

  let title; let sub; let titleClass = "";
  if (!connected && !dirty) {
    title = "キーボードがつながっていません";
    sub = "つなぐと、キーボードに入っている現在の設定を読み込みます。";
    titleClass = "is-idle";
  } else if (!connected) {
    title = "変更はこの画面の中だけにあります";
    sub = "キーボードをつなぐまで、キーボードには届きません。";
  } else if (dirty) {
    title = "キーボードで試せます・まだ保存していません";
    sub = "電源を切ったり抜いたりすると、元の設定に戻ります。よければ「キーボードに保存」を押してください。";
  } else {
    title = "すべてキーボードに保存されています";
    sub = "キーボードを別のパソコンにつないでも、この設定のまま使えます。";
  }

  const chips = [];
  if (counts.key) chips.push(`キー配置 ${counts.key}か所`);
  if (counts.pointer) chips.push(`マウス操作 ${counts.pointer}項目`);

  // The notch is a sibling of the bar inside the same wrapper and sits behind
  // it, so it rises out from under the bar without moving anything.
  const notch = state.toast
    ? `<div class="${cls("notch", state.toastOut && "is-out", state.toastError && "is-error")}">
        <div>
          ${svg(state.toastError ? ICON.warn : ICON.check, 14, 2.6)}
          ${esc(state.toast)}
          <button type="button" ${act("toast-close")} aria-label="閉じる">${svg(ICON.close, 11, 2.4)}</button>
        </div>
      </div>`
    : "";

  return `<div class="savebar-wrap">
      ${notch}
      <div class="savebar">
        <div class="steps">${steps}</div>
        <div class="savebar-text">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="savebar-title ${titleClass}">${title}</span>
            ${chips.map((c) => `<span class="savebar-chip">${c}</span>`).join("")}
          </div>
          <div class="savebar-sub">${sub}</div>
        </div>
        <div class="savebar-actions">
          ${dirty ? `<button type="button" class="btn-discard" ${act("discard")} ${state.busy ? "disabled" : ""}>${svg(ICON.undo, 14)}${connected ? "元に戻す" : "変更を取り消す"}</button>` : ""}
          ${connected ? `<button type="button" class="${cls("btn-save", dirty && "is-live")}" ${dirty ? act("save") : ""} ${state.busy || !dirty ? "disabled" : ""}>${svg(ICON.keyboard, 15, 2.1)}キーボードに保存</button>` : ""}
          ${!connected ? `<button type="button" class="btn btn-accent" ${act("connect")} ${state.busy ? "disabled" : ""}>キーボードをつなぐ</button>` : ""}
          ${!connected && WebBluetoothTransport.supported() ? `<button type="button" class="btn" ${act("connect-ble")} ${state.busy ? "disabled" : ""}>Bluetoothでつなぐ</button>` : ""}
        </div>
      </div>
    </div>`;
}

// --- Render -----------------------------------------------------------------

function applyTheme() {
  const pal = PALETTE[state.dark ? "dark" : "light"];
  const root = document.documentElement;
  // A dark accent on a dark page disappears -- #1D2433 is one of the eight
  // swatches and would be invisible. Lift it rather than refuse to show it.
  const lift = state.dark && hexLum(state.accent) < 0.3;
  root.style.setProperty("--accent", lift ? `color-mix(in srgb, ${state.accent} 25%, #DCE3EE)` : state.accent);
  root.style.setProperty("--on-accent", lift ? "#151B2B" : onAccentFor(state.accent));
  for (const [k, v] of Object.entries(pal)) root.style.setProperty(`--${k}`, v);
  root.style.colorScheme = state.dark ? "dark" : "light";
  lsSet(LS.theme, { dark: state.dark, accent: state.accent });
}

/** Where the unlock key is, and how to reach the layer it sits on.
 *
 * Read out of the keymap rather than written down, because people can move
 * it -- a diagram that still pointed at the factory position would be worse
 * than no diagram. Before a keyboard is connected this is the sample keymap,
 * which is the shipped one, so it is right for anyone who has not moved it
 * and honest about being a default. */
function unlockKeyLocation() {
  const layers = state.keymap ?? [];
  for (let l = 0; l < layers.length; l++) {
    const bindings = layers[l]?.bindings ?? [];
    const key = bindings.findIndex((b) => /^&zen_unlock\b/.test((b ?? "").trim()));
    if (key < 0) continue;
    // The key that gets you to that layer, if it is not the base one. Only
    // momentary holds: a toggle or a sticky layer is not something to put in
    // a two-key picture.
    const base = layers[0]?.bindings ?? [];
    const hold = l === 0
      ? -1
      : base.findIndex((b) => new RegExp(`^&mo\\s+${l}$`).test((b ?? "").trim()));
    return { layer: l, key, hold };
  }
  return null;
}

/** A small picture of the whole board with one or two keys lit.
 *
 * Telling someone "the second row, leftmost on the left half" makes them
 * count. The board is already described in POS, so showing it costs little
 * and reads at a glance. */
function unlockKeyDiagram(where) {
  const U = 17, GAP = 2.5, PAD = 6;
  const { maxX, bodies, splitFrom, ball } = KB.diagram;
  // How far apart the two halves are drawn, for a board that has two.
  const SPLIT = 1.6 * U;
  const xOf = (x) => PAD + x * (U + GAP) + (splitFrom != null && x >= splitFrom ? SPLIT : 0);
  const yOf = (y) => PAD + y * (U + GAP);
  const w = xOf(maxX) + U + PAD;
  const h = yOf(3) + U + PAD;

  const body = ([fromX, toX]) =>
    `<rect x="${(xOf(fromX) - PAD).toFixed(1)}" y="0" `
    + `width="${(xOf(toX) + U + PAD - (xOf(fromX) - PAD)).toFixed(1)}" height="${h.toFixed(1)}" `
    + `rx="9" fill="var(--thumb)" stroke="var(--case-frame)" stroke-width="1.2" />`;

  const keys = POS.map((p, i) => {
    const lit = i === where.key;
    const held = i === where.hold;
    const fill = lit ? "var(--accent)" : "var(--fill2)";
    const extra = held && !lit
      ? ` stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="3 2"`
      : ` stroke="var(--cap-edge)" stroke-width="0.8"`;
    return `<rect x="${xOf(p.x).toFixed(1)}" y="${yOf(p.y).toFixed(1)}" `
      + `width="${U}" height="${U}" rx="3.5" fill="${fill}"${extra} />`;
  }).join("");

  // The gap in the Uni's thumb row is the trackball, not a missing key.
  // Drawing it keeps the picture recognisable as the board on the desk.
  const socket = ball
    ? `<circle cx="${(xOf(ball.x) + (ball.span * U + (ball.span - 1) * GAP) / 2).toFixed(1)}" `
      + `cy="${(yOf(ball.y) + U / 2).toFixed(1)}" r="${(U * 0.62).toFixed(1)}" `
      + `fill="var(--fill)" stroke="var(--cap-edge)" stroke-width="0.8" />`
    : "";

  return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" width="100%" style="max-width:360px;height:auto"
       role="img" aria-label="キーボードの図。接続キーの位置を示しています">`
    + bodies.map(body).join("") + socket + keys
    + `</svg>`;
}

/** The press, in words: which key, and what to hold while pressing it.
 *
 * Read off the keymap rather than written out, because the connect key can be
 * moved -- and is in a different place on each board to begin with. */
function unlockSteps() {
  const where = unlockKeyLocation();
  if (!where) return "キーボードの<b>接続キー</b>を押す";
  const key = `<b>${esc(keyInWords(where.key))}</b>`;
  return where.hold >= 0
    ? `${esc(keyInWords(where.hold))}を押しながら、${key}を押す`
    : `${key}を押す`;
}

/** Where a key is, in one line of text -- for the places that have no room
 *  for the picture above.
 *
 * The legend in brackets is the key's own letter on the base layer, which is
 * what is printed on the cap someone is looking at. Only plain keys get one:
 * "L5 の位置" would send someone hunting for a cap that says no such thing. */
function keyInWords(index) {
  const { rowN, colN, hand } = keyWhere(index);
  const base = state.keymap?.[0]?.bindings?.[index];
  const d = base ? describe(base) : null;
  const legend = d && d.style === "key" && d.main ? `（${d.main} の位置）` : "";
  return `${hand ? hand + "の" : ""}上から ${rowN} 段目・左から ${colN} 番目${legend}`;
}

/** What has to happen on the keyboard before the browser can find it.
 *
 * Opening the chooser straight away would start everyone off with an empty
 * list, because a keyboard in normal use does not advertise -- see the
 * filters in protocol.js. The press is not an extra hurdle put in the way of
 * connecting; it is the thing that makes connecting possible, and it is also
 * what permits the writing. Saying so once, before the list, is cheaper than
 * explaining an empty list afterwards. */
function renderBleIntro() {
  const where = unlockKeyLocation();
  return `<div class="help-card">
      <div class="help-head">
        <span class="group-icon">${svg(ICON.bt, 16, 1.9)}</span>
        <span class="group-title">Bluetoothでつなぐ手順</span>
        <button type="button" class="btn-plain" style="margin-left:auto" ${act("ble-intro-close")} aria-label="閉じる">${svg(ICON.close, 12, 2.4)}</button>
      </div>
      <div class="help-body">
        <div class="help-text">
          <ol class="ble-steps">
            <li>
              <p>まず、キーボードの<b>接続キー</b>を押してください。</p>
              ${where ? `<div class="unlock-art">
                ${unlockKeyDiagram(where)}
                <p class="unlock-art-cap">${where.hold >= 0
                  ? `<b>点線のキーを押しながら</b>、<b>色のついたキー</b>を1回押します`
                  : `<b>色のついたキー</b>を1回押します`}</p>
              </div>` : ""}
              <p class="ble-steps-note">このキーを押したあとの<b>1分以内</b>に次へ進んでください。<br>
              接続キーは、キーの設定で「Bluetoothの接続キー」を選べば好きな場所に移せます。</p>
            </li>
            <li>
              <p>下のボタンを押すとブラウザのポップアップ画面（ペアリング設定）が表示されますので、お使いのキーボード（${Object.values(KEYBOARDS).map((k) => `<b>${esc(k.name)}</b>`).join(" / ")}）を選んでください。</p>
              <div style="margin-top:10px">
                <button type="button" class="btn btn-accent" ${act("ble-intro-go")} ${state.busy ? "disabled" : ""}>キーボードを選ぶ</button>
              </div>
              <p class="ble-steps-note">この画面に ZEN が出てこないときは、1 の接続キーが押せていないか、押してから1分以上たっています。もう一度押してから、このボタンを押してください。</p>
            </li>
          </ol>
        </div>
      </div>
    </div>`;
}

/** The card that stays on screen after a connect fails.
 *
 * The toast says the one thing most people need and then goes; this is for
 * when that did not help. The screenshot is the point of it: the alternative
 * was telling people to open Chrome's developer tools, which is not something
 * to ask of someone who bought a keyboard. */
function renderConnectHelp() {
  const busy = state.connectHelp === "busy";
  // The cable's remedy -- clear the remembered serial port, with a screenshot
  // of where -- is simply not where the Bluetooth one lives, so the card
  // cannot be shared between them past the first line.
  const ble = state.connectHelpBle;
  return `<div class="help-card">
      <div class="help-head">
        <span class="group-icon">${svg(ICON.warn, 16, 1.9)}</span>
        <span class="group-title">${busy ? "ZEN と接続できませんでした" : "ZEN から応答がありません"}</span>
        <button type="button" class="btn-plain" style="margin-left:auto" ${act("help-close")} aria-label="閉じる">${svg(ICON.close, 12, 2.4)}</button>
      </div>
      <div class="help-body">
        <div class="help-text">
          <p class="help-lead">${busy
            ? "ZEN を開いている<b>他のタブやアプリ</b>があると、こちらからは開けません。心当たりがあれば閉じて、もう一度お試しください。"
            : ble
              ? "もう一度「Bluetoothでつなぐ」を押してください。"
              : "ケーブルを挿し直して、もう一度お試しください。"}</p>
          ${ble
            ? `<p class="help-lead"><b>キーボードの接続キーを押してから</b>、もう一度「Bluetoothでつなぐ」を押してください。</p>
          <ol class="help-steps">
            <li>${unlockSteps()}</li>
            <li>そのまま「Bluetoothでつなぐ」を押す</li>
            <li>一覧の <b>${esc(KB.name)}</b> を選ぶ</li>
          </ol>
          <p class="help-lead">ふだん使っているキーボードは、電波を出さずに動いています。接続キーを押したあとの1分間だけ一覧に出てきます。</p>
          <p class="help-lead">一覧に ZEN があるのに選んでも繋がらないときは、押す前の古い項目です。接続キーを押してから選び直してください。</p>`
            : `<p class="help-lead">それでも変わらないときは、ブラウザが覚えている接続先を一度消すと直ることがあります。</p>
          <ol class="help-steps">
            <li>アドレスバーの左にあるアイコンを押す</li>
            <li>「ZEN シリアルポート」の右の <b>✕</b> を押す</li>
            <li>このページを再読み込みして、もう一度「キーボードをつなぐ」</li>
          </ol>
          <p class="help-lead">ここに <b>ZEN 以外</b>のものが並んでいたら、そちらにつなぎにいって失敗している可能性があります。まとめて消してしまって大丈夫です。</p>`}
        </div>
        ${ble ? "" : `<figure class="help-shot">
          <img src="assets/serial-permission.png" width="350" height="268"
               alt="Chrome のアドレスバー左のアイコンを押したところ。「ZEN シリアルポート」の行に ✕ ボタンがある" />
          <figcaption>Chrome の場合。お使いのバージョンによって見た目が少し違うことがあります</figcaption>
        </figure>`}
      </div>
    </div>`;
}

function render() {
  applyTheme();

  // The whole page is rebuilt on every change, which costs three things that
  // have to be put back by hand: the window scroll (keepScroll), the scroll
  // offset of anything scrollable inside it, and the focus.
  const scrollers = new Map();
  for (const el of document.querySelectorAll("[data-scroll]")) {
    scrollers.set(el.dataset.scroll, el.scrollTop);
  }

  // Focus: a text field the user is typing into would otherwise lose it on the
  // first keystroke.
  const focused = document.activeElement;
  const focusKey = focused && focused.dataset ? focused.dataset.f : null;
  const selStart = focusKey && focused.selectionStart;
  const selEnd = focusKey && focused.selectionEnd;

  const counts = { key: keyChangeCount(), pointer: pointerChangeCount() };
  const showBoard = state.tab === "keymap" || state.tab === "combo" || state.tab === "color";

  let under = "";
  if (state.tab === "keymap") under = renderEditor();
  else if (state.tab === "combo") under = renderComboPanel();
  else if (state.tab === "color") under = renderColor();

  const body = `<div class="shell">
      ${renderRail(counts)}
      <div class="main">
        ${renderHeader()}
        <div style="height:16px"></div>
        ${state.bleIntro ? renderBleIntro() + '<div style="height:16px"></div>' : ""}
        ${state.connectHelp ? renderConnectHelp() + '<div style="height:16px"></div>' : ""}
        ${showBoard ? `<div class="stack">${renderBoardCard()}${under}</div>` : ""}
        ${state.tab === "macro" ? renderMacroPanel() : ""}
        ${state.tab === "pointer" ? renderPointer() : ""}
        ${state.tab === "bt" ? renderBluetooth() : ""}
        <div class="grow"></div>
        ${renderSaveBar(counts)}
      </div>
      ${state.resetConfirm ? renderResetConfirm() : ""}
      ${state.wipeConfirm ? renderWipeConfirm(state.wipeConfirm) : ""}
      ${state.leaveConfirm ? renderLeaveConfirm() : ""}
    </div>`;

  keepScroll(() => {
    document.getElementById("app").innerHTML = body;
    for (const [key, top] of scrollers) {
      const el = document.querySelector(`[data-scroll="${key}"]`);
      if (el) el.scrollTop = top;
    }
  });

  if (focusKey) {
    const next = document.querySelector(`[data-f="${focusKey}"]`);
    if (next) {
      // preventScroll, or focusing scrolls the field into view and undoes the
      // position just restored above.
      next.focus({ preventScroll: true });
      if (typeof selStart === "number" && next.setSelectionRange && next.type !== "range") {
        try { next.setSelectionRange(selStart, selEnd); } catch (_error) { /* unsupported input type */ }
      }
    }
  }
}


/** Combos and macros are saved on their own pages, not by the save bar at the
 *  bottom -- so leaving the page is where the work goes missing. Assigning an
 *  unsaved macro to a key and saving the keymap looked like it worked and did
 *  not, which is the worst version of this. */
function renderLeaveConfirm() {
  const { from } = state.leaveConfirm;
  const what = from === "macro" ? "マクロ" : "コンボ";
  const count = from === "macro" ? macroChangeCount() : comboChangeCount();
  return `<div class="modal-back" ${act("leave-cancel")}>
      <div class="modal" role="alertdialog" aria-modal="true" data-act="noop" data-stop>
        <div class="modal-icon">${svg(ICON.warn, 20)}</div>
        <h2>${what}が保存されていません</h2>
        <p>${count} 件、キーボードに書き込んでいない変更があります。このまま移ると、画面には残りますが<b>キーボードには入りません</b>。</p>
        ${from === "macro" ? "<p>キー配置でこのマクロを割り当てても、中身が入っていなければ押したときに何も起きません。</p>" : ""}
        <div class="modal-actions">
          <button type="button" class="modal-cancel" ${act("leave-cancel")}>この画面に戻る</button>
          <button type="button" class="modal-cancel" ${act("leave-discard")}>保存せずに移る</button>
          <button type="button" class="modal-confirm" ${act("leave-save")}>保存して移る</button>
        </div>
      </div>
    </div>`;
}

function renderResetConfirm() {
  return `<div class="modal-back" ${act("keyboard-reset-cancel")}>
      <div class="modal" role="alertdialog" aria-modal="true" data-act="noop" data-stop>
        <div class="modal-icon">${svg(ICON.warn, 20)}</div>
        <h2>出荷時の設定に戻しますか？</h2>
        <p>この画面で変更したキー配置とマウス操作が、キーボードから消えます。ファームウェアに入っている元の設定に戻ります。この操作は取り消せません。</p>
        <p>無線の登録（ペアリング）は消えません。</p>
        <div class="modal-actions">
          <button type="button" class="modal-cancel" ${act("keyboard-reset-cancel")}>キャンセル</button>
          <button type="button" class="modal-confirm" ${act("keyboard-reset-confirm")}>戻す</button>
        </div>
      </div>
    </div>`;
}

/**
 * Wiping every combo or every macro off the keyboard. This used to swap the
 * button row for a "本当に消す" alongside a line of red text, which asked for a
 * second click in the place the first one had just been -- easy to finish
 * without reading, and unlike every other irreversible action in here, which
 * already opened a dialog.
 */
function renderWipeConfirm(kind) {
  const macro = kind === "macro";
  const title = macro ? "マクロをすべて消しますか？" : "コンボをすべて消しますか？";
  const body = macro
    ? `この画面で作ったマクロ ${state.macroRuntime?.slots ?? 4} 本が、キーボードからすべて消えます。保存した分も消えます。この操作は取り消せません。`
    : "この画面で作ったコンボが、キーボードからすべて消えます。保存した分も消えます。この操作は取り消せません。";
  const busy = macro ? state.macroBusy : state.comboBusy;
  return `<div class="modal-back" ${act("wipe-cancel")}>
      <div class="modal" role="alertdialog" aria-modal="true" data-act="noop" data-stop>
        <div class="modal-icon">${svg(ICON.warn, 20)}</div>
        <h2>${title}</h2>
        <p>${body}</p>
        <div class="modal-actions">
          <button type="button" class="modal-cancel" ${act("wipe-cancel")}>キャンセル</button>
          <button type="button" class="modal-confirm" ${act(macro ? "macro-reset" : "combo-device-reset")} ${busy ? "disabled" : ""}>すべて消す</button>
        </div>
      </div>
    </div>`;
}

function renderBtConfirm(bonded) {
  return `<div class="modal-back" ${act("bt-cancel")}>
      <div class="modal" role="alertdialog" aria-modal="true" data-act="noop" data-stop>
        <div class="modal-icon">${svg(ICON.warn, 20)}</div>
        <h2>すべての登録を消しますか？</h2>
        <p>登録済みの ${bonded} 台との接続がすべて解除されます。もう一度使うには、それぞれの機器で登録し直す必要があります。この操作は取り消せません。</p>
        <div class="modal-actions">
          <button type="button" class="modal-cancel" ${act("bt-cancel")}>キャンセル</button>
          <button type="button" class="modal-confirm" ${act("bt-clear-all-confirm")}>すべて消す</button>
        </div>
      </div>
    </div>`;
}

// --- Startup animation ------------------------------------------------------
//
// The ZEN wordmark fades in, "Configurator" is typed below it, backspaced, and
// the time of day is typed in its place; then the line is select-all'd and
// deleted and the overlay leaves.
//
// Driven by timers rather than the 30-odd keyframes the design prototype used,
// because the app rebuilds #app on every state change and CSS animations
// inside it would restart each time. The splash therefore lives in its own
// element next to #app and is never touched by render().
//
// Characters are switched on and off whole (max-width 0 <-> 1.2em with no
// transition): the stepped look is the point, so nothing is interpolated.

const SPLASH = { type: 60, back: 40, start: 1450, holdBeforeBack: 550, gapAfterBack: 250, read: 2200, beforeDelete: 500, exit: 900 };
const splashTimers = [];

function splashGreeting() {
  const h = new Date().getHours();
  return h < 11 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function clearSplash() {
  while (splashTimers.length) clearTimeout(splashTimers.pop());
  const host = document.getElementById("splash");
  if (host) host.innerHTML = "";
  state.splash = "";
}

function runSplash() {
  const host = document.getElementById("splash");
  if (!host) return;
  while (splashTimers.length) clearTimeout(splashTimers.pop());
  state.splash = "run";

  const first = Array.from("Configurator");
  const second = Array.from(splashGreeting());
  const chars = first.map((c, i) => `<span data-c="a${i}">${esc(c)}</span>`)
    .concat(second.map((c, i) => `<span data-c="b${i}">${esc(c)}</span>`)).join("");

  host.innerHTML = `<div class="splash" aria-hidden="true">
      ${logoSvg("zen", 58, 'class="splash-logo is-in" width="190"')}
      <div class="splash-line">
        <span class="pad"></span>
        <span class="splash-word">${chars}</span>
        <span class="splash-caret"></span>
      </div>
    </div>`;

  const root = host.querySelector(".splash");
  const logo = host.querySelector(".splash-logo");
  const word = host.querySelector(".splash-word");
  const caret = host.querySelector(".splash-caret");
  const at = (ms, fn) => splashTimers.push(setTimeout(fn, ms));
  const ch = (key) => word.querySelector(`[data-c="${key}"]`);

  // Someone who has seen it once should not have to sit through it again.
  root.addEventListener("click", clearSplash);

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    at(300, clearSplash);
    return;
  }

  const s = SPLASH;
  at(900, () => { caret.classList.add("is-on", "is-blink"); });

  const typed = s.start + first.length * s.type;
  first.forEach((_c, i) => at(s.start + i * s.type, () => ch(`a${i}`).classList.add("is-in")));

  const backStart = typed + s.holdBeforeBack;
  first.forEach((_c, i) => at(backStart + (first.length - 1 - i) * s.back, () => ch(`a${i}`).classList.remove("is-in")));

  const second0 = backStart + first.length * s.back + s.gapAfterBack;
  second.forEach((_c, i) => at(second0 + i * s.type, () => ch(`b${i}`).classList.add("is-in")));

  const end = second0 + second.length * s.type;
  const select = end + s.read;
  const del = select + s.beforeDelete;
  at(select, () => word.classList.add("is-sel"));
  at(del, () => word.classList.add("is-del"));
  at(del + 350, () => { logo.classList.remove("is-in"); logo.classList.add("is-out"); });
  at(del + s.exit, () => root.classList.add("is-gone"));
  at(del + s.exit + 180, clearSplash);
}

// --- Events -----------------------------------------------------------------

function selectKeyAt(index) {
  if (state.active && index === state.sel) {
    state.active = false;
  } else {
    state.sel = index;
    state.active = true;
    state.search = "";
    state.ed = parseInto(state.keymap[state.layer].bindings[index]);
  }
  render();
}

function setRole(id) {
  const e = state.ed;
  if (id === "layer") e.kind = LAYER_MODE[e.kind] ? e.kind : "mo";
  else if (id === "mkp") { e.kind = "mkp"; e.opt = MOUSE[e.opt] ? e.opt : "LCLK"; }
  else if (id === "bt") { e.kind = "bt"; e.opt = e.opt && e.opt.startsWith("BT_") ? e.opt : "BT_SEL 0"; }
  else if (id === "out") { e.kind = "out"; e.opt = e.opt && e.opt.startsWith("OUT_") ? e.opt : "OUT_TOG"; }
  else if (id === "mt") { e.kind = "mt"; e.hold = e.hold || "LSHFT"; }
  else if (id === "zen_macro") { e.kind = "zen_macro"; e.macroSlot = e.macroSlot ?? 0; }
  else e.kind = id; // zero-parameter roles, zen_unlock among them
  writeBinding(composeBinding());
}

/** Apply one proposal from the current mood, remembering what it replaced.
 *
 * Everything it sets is an ordinary colour choice, saved like any other, so
 * "ひとつ戻す" is the only thing that knows a proposal happened. */
function suggestLook() {
  const L = state.look;
  const mood = state.recMood === "season" ? seasonNow() : state.recMood;
  const r = recipeFor(mood, state.recLast && state.recLast.sig);

  const paint = { ...L.paint };
  for (const i of KB.arrowKeys) paint[i] = CAPS[r.accent][1];

  state.recUndo = [L, ...state.recUndo].slice(0, 10);
  state.recLast = r;
  setLook({
    // Only the two dark families come with a black case.
    model: r.base === 2 || r.base === 3 ? "black" : "white",
    cap: CAPS[r.base][1], bumper: BUMPERS[r.sub][1], ball: BALLS[r.ball][1], paint,
    mat: r.mat, plate: PLATE_FOR[r.base],
    // A white or grey bumper gives the acrylic nothing to take its tint from,
    // so it borrows the accent instead.
    tint: r.mat === "solid" ? (L.tint || "NONE") : TINT_FOR[r.sub === 0 || r.sub === 1 ? r.accent : r.sub],
  });
}

const CLICK = {
  connect: () => connect(),
  "connect-ble": () => { state.bleIntro = true; state.connectHelp = null; render(); },
  "ble-intro-go": () => { state.bleIntro = false; connect("ble"); },
  "ble-intro-close": () => { state.bleIntro = false; render(); },
  disconnect: () => disconnect(),
  save: () => saveToKeyboard(),
  discard: () => discardChanges(),
  "pointer-reset": () => resetPointer(),

  "theme-toggle": () => { state.themeOpen = !state.themeOpen; state.presetsOpen = false; render(); },
  "presets-toggle": () => { state.presetsOpen = !state.presetsOpen; state.themeOpen = false; render(); },
  "set-dark": (a) => { state.dark = a === "1"; render(); },
  "pick-open": (a) => {
    const next = state.pick === a ? null : a;
    closePick();
    state.pick = next;
    if (state.pick) state.pickHue = hexToHsv(pickTargetHex())[0];
    render();
  },
  "pick-close": () => { closePick(); render(); },
  "pick-recent": (a) => {
    if (state.pick === "accent") setAccentLive(a);
    else setLookLive(state.pick, a);
    state.pickHue = hexToHsv(a)[0];
    render();
  },

  "set-accent": (a) => { state.accent = a; state.hexDraft = a.slice(1); state.hexInvalid = false; render(); },
  "reset-accent": () => { state.accent = DEFAULT_ACCENT; state.hexDraft = DEFAULT_ACCENT.slice(1); state.hexInvalid = false; render(); },

  "preset-add": () => addPreset(),
  "preset-delete": (a) => deletePreset(a),
  "preset-apply": (a) => {
    const preset = loadPresets().find((p) => p.name === a);
    if (!preset) return;
    state.lastPreset = a;
    state.presetsOpen = false;
    applySnapshot(preset.data, `「${a}」`);
  },
  export: () => exportFile(),
  import: () => importFile(),

  tab: (a) => {
    if (a !== state.tab) {
      const unsaved = state.tab === "macro" ? macroChangeCount()
        : state.tab === "combo" && state.comboLive ? comboChangeCount()
        : 0;
      if (unsaved > 0) {
        state.leaveConfirm = { from: state.tab, to: a };
        render();
        return;
      }
    }
    state.tab = a;
    state.wipeConfirm = null;
    // Tabs are state, not URLs, so GA4 sees one page_view for the whole
    // session and nothing after it. Without this the only thing the numbers
    // could say is how many people opened the page.
    track("tab_view", { tab: a });
    render();
    // First visit to the combo tab with a remembered file: load it rather than
    // making the user press a button for something they already chose.
    if (a === "combo" && !state.combos && !state.comboBusy && !state.comboRuntime
        && canWriteKeymapInPlace() && keymapPath()) {
      loadCombos();
    }
  },
  layer: (a) => {
    state.layer = Number(a);
    state.search = "";
    state.ed = parseInto(state.keymap[state.layer].bindings[state.sel]);
    render();
  },
  tip: () => { state.tip = !state.tip; render(); },
  rename: () => { state.renaming = !state.renaming; render(); },
  key: (a) => {
    const index = Number(a);
    if (state.tab === "color") {
      // Same colour again means "unpaint": the cap goes back to the base.
      const paint = { ...state.look.paint };
      if (paint[index] === state.look.brush) delete paint[index];
      else paint[index] = state.look.brush;
      setLook({ paint });
      return;
    }
    if (state.tab === "combo") {
      const sel = state.combos && state.combos.find((c) => c.uid === state.comboSel);
      if (!sel) return;
      const present = sel.keyPositions.includes(index);
      if (!present && state.comboRuntime && sel.keyPositions.length >= state.comboRuntime.maxKeys) {
        toast(`このファームウェアで同時に押せるのは ${state.comboRuntime.maxKeys} キーまでです`, true);
        return;
      }
      sel.keyPositions = present
        ? sel.keyPositions.filter((k) => k !== index)
        : sel.keyPositions.concat([index]).sort((a, b) => a - b);
      render();
      return;
    }
    selectKeyAt(index);
  },
  deselect: () => { state.active = false; render(); },
  advanced: () => { state.advanced = !state.advanced; render(); },
  role: (a) => setRole(a),
  "macro-slot": (a) => { state.ed.macroSlot = Number(a); writeBinding(composeBinding()); },
  "layer-mode": (a) => { state.ed.kind = a; writeBinding(composeBinding()); },
  "layer-arg": (a) => { state.ed.layerArg = Number(a); writeBinding(composeBinding()); },
  hold: (a) => { state.ed.hold = a; writeBinding(composeBinding()); },
  mod: (a) => { state.ed.mods[a] = !state.ed.mods[a]; writeBinding(composeBinding()); },
  opt: (a) => { state.ed.opt = a; writeBinding(composeBinding()); },
  "pick-key": (a) => { state.ed.keyName = a; writeBinding(composeBinding()); },
  cat: (a) => { state.cat = a; render(); },

  "leave-cancel": () => { state.leaveConfirm = null; render(); },
  "leave-discard": () => {
    const { from, to } = state.leaveConfirm;
    state.leaveConfirm = null;
    // Put the page back to what the keyboard actually holds, so the screen
    // never shows a macro the keyboard has not got.
    if (from === "macro") state.macros = copyMacros(state.savedMacros ?? []);
    else state.combos = copyCombos(state.savedCombos ?? []);
    state.tab = to;
    render();
  },
  "leave-save": async () => {
    const { from, to } = state.leaveConfirm;
    state.leaveConfirm = null;
    render();
    if (from === "macro") await saveMacrosToDevice();
    else await saveCombos();
    // A refused save (a macro still holding a key, keys down for a combo)
    // leaves the edits in place, so staying put is the only honest move.
    const stillUnsaved = from === "macro" ? macroChangeCount() : comboChangeCount();
    if (stillUnsaved === 0) state.tab = to;
    render();
  },
  "wipe-ask": (a) => { state.wipeConfirm = a; render(); },
  "wipe-cancel": () => { state.wipeConfirm = null; render(); },
  "macro-reload": () => loadMacrosFromDevice(),
  "macro-save": () => saveMacrosToDevice(),
  "macro-reset": () => resetMacrosOnDevice(),
  "macro-sel": (a) => { state.macroSel = Number(a); render(); },
  "macro-op": (a) => { state.macroOp = Number(a); render(); },
  "macro-key": (a) => {
    const value = KEYCODE_VALUES[a];
    if (value === undefined) {
      toast(`${a} はまだマクロに入れられません`, true);
      return;
    }
    macroAdd({ op: state.macroOp ?? MACRO_OP.TAP, value });
  },
  "macro-wait": (a) => macroAdd({ op: MACRO_OP.WAIT, value: Number(a) }),
  "macro-text": () => {
    const input = document.getElementById("macro-text");
    const text = (input?.value ?? "").trim();
    if (!text) return;
    // Letters go in as their own name, digits as ZMK spells them (N1..N0),
    // and anything else is looked up as-is -- the picker is there for the
    // ones that need a shift.
    for (const ch of text) {
      const name = /[a-zA-Z]/.test(ch) ? ch.toUpperCase()
        : /[0-9]/.test(ch) ? `N${ch}`
        : ch === " " ? "SPACE"
        : null;
      const value = name === null ? undefined : KEYCODE_VALUES[name];
      if (value === undefined) {
        toast(`${ch} は下のキー一覧から登録してください`, true);
        return;
      }
      macroAdd({ op: MACRO_OP.TAP, value });
    }
    if (input) input.value = "";
    render();
  },
  "macro-up": (a) => {
    const i = Number(a);
    const steps = state.macros[state.macroSel].steps;
    [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
    render();
  },
  "macro-del": (a) => {
    state.macros[state.macroSel].steps.splice(Number(a), 1);
    render();
  },

  "combo-pick": () => loadCombos({ pick: true }),
  "combo-device-reload": () => loadCombosFromDevice(),
  "combo-device-reset": () => resetCombosOnDevice(),
  "combo-reload": () => loadCombos(),
  "combo-save": () => saveCombos(),
  "combo-add": () => {
    if (state.comboRuntime && state.combos.length >= state.comboRuntime.slots) {
      toast(`このファームウェアのコンボは ${state.comboRuntime.slots} 件までです`, true);
      return;
    }
    const combo = {
      uid: ++comboUid, name: null, keyPositions: [], bindings: "&kp ESCAPE",
      layers: [state.layer], timeoutMs: COMBO_DEFAULT_TIMEOUT_MS, extra: [],
    };
    state.combos.push(combo);
    state.comboSel = combo.uid;
    render();
  },
  "combo-sel": (a) => {
    const uid = Number(a);
    state.comboSel = state.comboSel === uid ? null : uid;
    render();
  },
  "combo-out-macro": (a) => {
    const sel = state.combos.find((c) => c.uid === state.comboSel);
    if (sel) sel.bindings = `&zen_macro ${Number(a)}`;
    render();
  },
  "combo-out": (a) => {
    const sel = state.combos.find((c) => c.uid === state.comboSel);
    if (sel) sel.bindings = `&kp ${a}`;
    render();
  },
  "combo-delete": () => {
    state.combos = state.combos.filter((c) => c.uid !== state.comboSel);
    state.comboSel = null;
    render();
  },

  "bt-select": (a) => bleAction(BLE_ACTION.SELECT, Number(a)),
  "bt-disconnect": (a) => bleAction(BLE_ACTION.DISCONNECT, Number(a)),
  "bt-clear": (a) => bleAction(BLE_ACTION.CLEAR, Number(a)),
  "export-keymap": () => exportKeymapFile(),

  "keyboard-reset": () => { state.resetConfirm = true; state.presetsOpen = false; render(); },
  "keyboard-reset-cancel": () => { state.resetConfirm = false; render(); },
  "keyboard-reset-confirm": () => resetKeyboard(),

  "bt-clear-all": () => { state.btConfirm = true; render(); },
  "bt-cancel": () => { state.btConfirm = false; render(); },
  "bt-clear-all-confirm": () => {
    state.btConfirm = false;
    bleAction(BLE_ACTION.CLEAR_ALL, 0);
  },

  "look-model": (a) => {
    const m = MODELS[a];
    // The model is the standard build, so it puts the plate back to paint --
    // acrylic is something you choose afterwards.
    setLook({ model: a, plate: m.plate, mat: "solid", bumper: m.bumper, cap: m.cap, ball: m.ball });
  },
  "look-bumper": (a) => setLook({ bumper: a }),
  "look-cap": (a) => setLook({ cap: a }),
  "look-ball": (a) => setLook({ ball: a }),
  "look-brush": (a) => setLook({ brush: a }),
  "look-mat": (a) => setLook({ mat: a }),
  "look-plate": (a) => setLook({ plate: a, mat: "solid" }),
  "look-tint": (a) => setLook({ tint: a }),

  "rec-mood": (a) => { state.recMood = a; render(); },
  "rec-suggest": () => suggestLook(),
  "rec-undo": () => {
    if (!state.recUndo.length) return;
    const [previous, ...rest] = state.recUndo;
    state.recUndo = rest;
    // Nothing left to step back from means nothing left to reroll away from.
    if (!rest.length) state.recLast = null;
    state.look = previous;
    saveLook();
    render();
  },
  "look-arrows": () => setLook({ paint: { ...state.look.paint, ...arrowPaint() } }),
  "look-clear": () => setLook({ paint: {} }),

  "splash-replay": () => { state.themeOpen = false; render(); runSplash(); },

  "toast-close": () => { state.toast = ""; state.toastOut = false; render(); },
  "help-close": () => { state.connectHelp = null; render(); },
};

function onToggleSwitch(action) {
  const key = action.replace("toggle-", "");
  if (key === "look-reflect") return setLook({ reflect: !state.look.reflect });
  if (POINTER_WIRE_KEYS.includes(key)) writePointer({ [key]: !state.pointer[key] });
  else { state.pointer[key] = !state.pointer[key]; render(); }
}

function init() {
  const app = document.getElementById("app");

  app.addEventListener("click", (event) => {
    const el = event.target.closest("[data-act]");
    if (!el) return;
    // A click inside the dialog must not fall through to the backdrop.
    if (el.hasAttribute("data-stop")) return;
    const action = el.dataset.act;
    if (action.startsWith("toggle-")) return onToggleSwitch(action);
    const handler = CLICK[action];
    if (handler) handler(el.dataset.a, el.dataset.b);
  });

  // Dragging in the picker's colour square. Pointer capture keeps the events
  // coming to the square even when the pointer leaves it mid-drag.
  app.addEventListener("pointerdown", (event) => {
    const sv = event.target.closest && event.target.closest("[data-pick-sv]");
    if (!sv) return;
    event.preventDefault();
    sv.setPointerCapture(event.pointerId);
    const move = (e) => applyPick(svHex(sv, e));
    const up = () => {
      sv.removeEventListener("pointermove", move);
      sv.removeEventListener("pointerup", up);
      sv.removeEventListener("pointercancel", up);
    };
    sv.addEventListener("pointermove", move);
    sv.addEventListener("pointerup", up);
    sv.addEventListener("pointercancel", up);
    applyPick(svHex(sv, event));
  });

  // Live readout while dragging a slider — state only, no re-render, so the
  // drag is not interrupted.
  app.addEventListener("input", (event) => {
    const t = event.target;
    if (t.hasAttribute("data-pick-hue")) {
      state.pickHue = Number(t.value);
      const sv = document.querySelector("[data-pick-sv]");
      if (sv) sv.style.setProperty("--hue", hsvToHex(state.pickHue, 1, 1));
      const [, sat, val] = hexToHsv(pickTargetHex());
      // A grey has no hue to keep, so dragging the strip would do nothing
      // visible. Give it full saturation instead, which is what the user is
      // reaching for when they drag a colour strip.
      applyPick(hsvToHex(state.pickHue, sat || 1, val || 1));
      return;
    }
    if (t.dataset.slider) {
      const key = t.dataset.slider;
      const value = Number(t.value);
      const spec = SLIDERS[key];
      if (key === "comboTerm") {
        const sel = state.combos && state.combos.find((c) => c.uid === state.comboSel);
        if (sel) sel.timeoutMs = value;
      } else {
        state.pointer[key] = value;
      }
      t.style.setProperty("--p", sliderPct(key, value));
      const readout = app.querySelector(`[data-readout="${key}"]`);
      if (readout) {
        readout.querySelector(".v").textContent = spec.fmt(value);
        readout.querySelector(".w").textContent = spec.word(value);
      }
      return;
    }
    if (t.dataset.search !== undefined && t.hasAttribute("data-search")) { state.search = t.value; render(); return; }
    if (t.hasAttribute("data-hex")) {
      const v = t.value.replace(/[^0-9A-Fa-f#]/g, "");
      if (validHex(v)) {
        state.accent = normHex(v);
        state.hexDraft = normHex(v).slice(1);
        state.hexInvalid = false;
      } else {
        state.hexDraft = v.replace(/^#/, "").toUpperCase();
        state.hexInvalid = v.replace(/^#/, "").length >= 6;
      }
      render();
      return;
    }
    if (t.hasAttribute("data-preset-name")) { state.presetName = t.value; return; }
    if (t.hasAttribute("data-layer-name")) {
      state.layerNames[state.layer] = t.value;
      lsSet(LS.layerNames, state.layerNames);
      // Re-render so the layer chip updates, but keep the caret (data-f).
      render();
    }
  });

  app.addEventListener("change", (event) => {
    const t = event.target;
    if (t.dataset.slider) {
      const key = t.dataset.slider;
      if (key === "comboTerm") return render();
      if (POINTER_WIRE_KEYS.includes(key)) return writePointer({ [key]: Number(t.value) });
      state.pointer[key] = Number(t.value);
      return render();
    }
    if (t.hasAttribute("data-raw")) return writeBinding(t.value);
  });

  // Close the header popovers when clicking elsewhere. The "was it inside a
  // popover?" test has to run in the capture phase: by the time the click
  // bubbles back up, the handler above has already re-rendered and the clicked
  // node is detached, so closest() would always say "outside".
  let insidePop = false;
  let insidePick = false;
  document.addEventListener("click", (event) => {
    const near = event.target.closest;
    insidePop = !!(near && event.target.closest(".pop-wrap"));
    // The swatch row and the hex row count as "inside": picking a preset while
    // the picker is open should not shut it.
    insidePick = !!(near && event.target.closest(".pick, .sw-row, .hex-row"));
  }, true);
  document.addEventListener("click", () => {
    let changed = false;
    if ((state.themeOpen || state.presetsOpen) && !insidePop) {
      state.themeOpen = false;
      state.presetsOpen = false;
      changed = true;
    }
    if (state.pick && !insidePick) {
      closePick();
      changed = true;
    }
    if (changed) render();
  });

  state.ed = parseInto(state.keymap[state.layer].bindings[state.sel]);
  render();
  runSplash();
}

document.addEventListener("DOMContentLoaded", init);

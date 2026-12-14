// ZEN Configurator — wire protocol client.
//
// Mirrors include/zen_config_wire.h and src/zen_config_serial_bridge.c
// exactly (magic/version/command/payload_len framing, request/response over
// the same USB-serial port used by the studio-rpc-usb-uart snippet). This is
// NOT ZMK Studio's protobuf/RPC protocol — it's a small bespoke one that
// talks directly to the ZEN firmware's own bridge.

"use strict";

const WIRE_MAGIC = 0x314e455a; // "ZEN1", little-endian, matches ZEN_CONFIG_WIRE_MAGIC
const WIRE_VERSION = 1;
const WIRE_HEADER_SIZE = 8;
const RESPONSE_BIT = 0x80;

const CMD = {
  GET_POINTER: 0x01,
  SET_POINTER: 0x02,
  SAVE_POINTER: 0x03,
  RESET_POINTER: 0x04,
  GET_AUTO_MOUSE: 0x05,
  SET_AUTO_MOUSE: 0x06,
  GET_KEYMAP_META: 0x10,
  GET_LAYER: 0x11,
  SET_BINDING: 0x12,
  SAVE_KEYMAP: 0x13,
  DISCARD_KEYMAP: 0x14,
  RESET_KEYMAP: 0x15,
  GET_STATUS: 0x20,
  GET_BLE_PROFILES: 0x21,
  BLE_ACTION: 0x22,
  // Editable combos. Shipping firmware is built without them and answers
  // "unknown command", which is how the app decides whether to offer the
  // keyboard-side combo editor at all.
  GET_COMBO_META: 0x30,
  SET_COMBO: 0x31,
  GET_COMBO: 0x32,
  SAVE_COMBO: 0x33,
  RESET_COMBO: 0x34,
  GET_MACRO_META: 0x40,
  SET_MACRO: 0x41,
  GET_MACRO: 0x42,
  SAVE_MACRO: 0x43,
  RESET_MACRO: 0x44,
};

/** A macro step's op. A wait applies after the step before it. */
const MACRO_OP = { TAP: 0, PRESS: 1, RELEASE: 2, WAIT: 3 };

// CMD_BLE_ACTION's first payload byte. Mirrors enum zen_config_ble_action.
const BLE_ACTION = {
  SELECT: 0,
  DISCONNECT: 1,
  CLEAR: 2,
  CLEAR_ALL: 3,
};

const STATUS = {
  0: "OK",
  1: "unknown command",
  2: "malformed frame",
  3: "invalid payload",
  4: "invalid location",
  5: "unknown behavior",
  6: "not supported (peripheral has no local keymap, or feature disabled)",
  7: "generic error",
  8: "keys are down -- let go of every key and try again",
  9: "locked -- press the unlock key on the keyboard",
};

/** Asked to change something over a carrier that has not been unlocked.
 *
 * Only ever seen over Bluetooth: the cable is never locked. Worth its own
 * name because it is the one refusal the person can do something about, and
 * what they have to do is on the keyboard rather than on screen. */
const STATUS_LOCKED = 9;

const BEHAVIOR_NAME_LEN = 16;
const BINDING_SIZE = BEHAVIOR_NAME_LEN + 4 + 4;
const POINTER_PAYLOAD_SIZE = 8;
const AUTO_MOUSE_PAYLOAD_SIZE = 6;
const COMBO_MAX_KEYS = 6;
const COMBO_PAYLOAD_SIZE = 8 + 2 * COMBO_MAX_KEYS + BINDING_SIZE;
const MACRO_MAX_STEPS = 16;
const MACRO_STEP_SIZE = 8;
const MACRO_PAYLOAD_SIZE = 4 + MACRO_MAX_STEPS * MACRO_STEP_SIZE;
const BLE_PROFILES_MAX = 8;
const BLE_PROFILES_PAYLOAD_SIZE = 2 + BLE_PROFILES_MAX;
const TRANSPORT_NAMES = { 0: "USB", 1: "BLE" };
const ROLE_NAMES = { 0: "standalone", 1: "central", 2: "peripheral" };

// --- Behavior param encode/decode -----------------------------------------

const BT_CMD_VALUES = { BT_CLR: 0, BT_NXT: 1, BT_PRV: 2, BT_SEL: 3, BT_CLR_ALL: 4, BT_DISC: 5 };
const OUT_VALUES = { OUT_TOG: 0, OUT_USB: 1, OUT_BLE: 2 };
const MOUSE_BTN_VALUES = { LCLK: 1, MB1: 1, RCLK: 2, MB2: 2, MCLK: 4, MB3: 4, MB4: 8, MB5: 16 };

// Matches zmk/app/include/dt-bindings/zmk/modifiers.h APPLY_MODS: modifier
// bits live in the top byte of the 32-bit keycode (mods << 24 | keycode).
// Wrappers nest (e.g. LC(LS(A))) because each APPLY_MODS only ORs its own
// bit into that shared top byte.
const MOD_BITS = { LC: 0x01, LS: 0x02, LA: 0x04, LG: 0x08, RC: 0x10, RS: 0x20, RA: 0x40, RG: 0x80 };

/** Parse "A", "RG(LEFT_BRACKET)", or nested "LC(LS(A))" into {value, mods}. */
function parseModifiedKeycode(token) {
  const m = /^(LC|LS|LA|LG|RC|RS|RA|RG)\((.*)\)$/.exec(token);
  if (!m) return token in KEYCODE_VALUES ? { value: KEYCODE_VALUES[token], mods: 0 } : null;
  const inner = parseModifiedKeycode(m[2].trim());
  if (!inner) return null;
  return { value: inner.value, mods: inner.mods | MOD_BITS[m[1]] };
}

/** Inverse of parseModifiedKeycode, for display. */
function decodeModifiedKeycode(rawValue) {
  const mods = (rawValue >>> 24) & 0xff;
  const base = rawValue & 0x00ffffff;
  let expr = KEYCODE_REVERSE.get(base) ?? String(base);
  for (const [modName, bit] of Object.entries(MOD_BITS)) {
    if (mods & bit) expr = `${modName}(${expr})`;
  }
  return expr;
}

// Reverse lookups (value -> canonical short name), built once. When several
// aliases share a value (e.g. AMPS/AMPERSAND), the shortest wins for display.
function buildReverseMap(forward) {
  const reverse = new Map();
  for (const [name, value] of Object.entries(forward)) {
    const current = reverse.get(value);
    if (!current || name.length < current.length) {
      reverse.set(value, name);
    }
  }
  return reverse;
}

const KEYCODE_REVERSE = buildReverseMap(KEYCODE_VALUES);
const BT_CMD_REVERSE = buildReverseMap(BT_CMD_VALUES);
const OUT_REVERSE = buildReverseMap(OUT_VALUES);
const MOUSE_BTN_REVERSE = buildReverseMap(MOUSE_BTN_VALUES);

// The wire protocol's binding "name" is zmk_behavior_get_binding()'s lookup
// key, which compares against the behavior device's runtime name — i.e. the
// devicetree node's own name (zmk/app/dts/behaviors/*.dtsi), NOT the short
// `&kp`-style DT label used in binding strings. Sending/parsing the short
// label directly fails silently on the wire (decode falls through to the
// generic display, encode gets "unknown behavior" back from the firmware).
const BEHAVIOR_DEVICE_NAMES = {
  trans: "transparent",
  none: "none",
  kp: "key_press",
  mo: "momentary_layer",
  to: "to_layer",
  tog: "toggle_layer",
  sl: "sticky_layer",
  mt: "mod_tap",
  lt: "layer_tap",
  mkp: "mouse_key_press",
  bt: "bluetooth",
  out: "outputs",
  // Not a ZMK behavior: ZEN's own, present only in firmware built with
  // editable macros. Its parameter is the macro slot.
  zen_macro: "zen_macro",
  // Also ZEN's own, in firmware that can be reached over Bluetooth. Takes no
  // parameter: it is one press meaning "I am standing at this keyboard".
  zen_unlock: "zen_unlock",
};
const BEHAVIOR_SHORT_NAMES = Object.fromEntries(
  Object.entries(BEHAVIOR_DEVICE_NAMES).map(([short, device]) => [device, short]),
);

/**
 * Parse a ZMK binding string like "&kp Q", "&kp RG(LEFT_BRACKET)", or
 * "&bt BT_SEL 0" into {name, param1, param2} for the wire protocol (name is
 * the firmware's behavior device name, e.g. "key_press"). Returns null when
 * the binding uses syntax this prototype doesn't understand yet — callers
 * should refuse to send those rather than guess.
 */
function encodeBinding(bindingString) {
  const tokens = bindingString.trim().replace(/^&/, "").split(/\s+/);
  const name = tokens[0];
  const args = tokens.slice(1);

  const params = (() => {
    switch (name) {
      case "trans":
      case "none":
      case "zen_unlock":
        return { param1: 0, param2: 0 };
      case "kp": {
        if (args.length !== 1) return null;
        const parsed = parseModifiedKeycode(args[0]);
        if (!parsed) return null;
        return { param1: ((parsed.mods << 24) | parsed.value) >>> 0, param2: 0 };
      }
      case "zen_macro":
      case "mo":
      case "to":
      case "tog":
      case "sl": {
        if (args.length !== 1 || !/^\d+$/.test(args[0])) return null;
        return { param1: Number(args[0]), param2: 0 };
      }
      case "mt": {
        if (args.length !== 2) return null;
        const first = parseModifiedKeycode(args[0]);
        const second = parseModifiedKeycode(args[1]);
        if (!first || !second) return null;
        return {
          param1: ((first.mods << 24) | first.value) >>> 0,
          param2: ((second.mods << 24) | second.value) >>> 0,
        };
      }
      case "lt": {
        // Hold-tap params are ordered the way the behavior's own bindings are
        // (<&mo>, <&kp>), so param1 is the layer and param2 the tapped key.
        if (args.length !== 2 || !/^\d+$/.test(args[0])) return null;
        const tapped = parseModifiedKeycode(args[1]);
        if (!tapped) return null;
        return { param1: Number(args[0]), param2: ((tapped.mods << 24) | tapped.value) >>> 0 };
      }
      case "mkp": {
        if (args.length !== 1 || !(args[0] in MOUSE_BTN_VALUES)) return null;
        return { param1: MOUSE_BTN_VALUES[args[0]], param2: 0 };
      }
      case "bt": {
        if (args[0] === "BT_SEL") {
          if (args.length !== 2 || !/^\d+$/.test(args[1])) return null;
          return { param1: BT_CMD_VALUES.BT_SEL, param2: Number(args[1]) };
        }
        if (args.length !== 1 || !(args[0] in BT_CMD_VALUES)) return null;
        return { param1: BT_CMD_VALUES[args[0]], param2: 0 };
      }
      case "out": {
        if (args.length !== 1 || !(args[0] in OUT_VALUES)) return null;
        return { param1: OUT_VALUES[args[0]], param2: 0 };
      }
      default:
        return null;
    }
  })();

  if (!params) return null;
  return { name: BEHAVIOR_DEVICE_NAMES[name], param1: params.param1, param2: params.param2 };
}

/** Best-effort inverse of encodeBinding, for displaying what the device sent. */
function decodeBinding(name, param1, param2) {
  const shortName = BEHAVIOR_SHORT_NAMES[name] ?? name;
  switch (shortName) {
    case "trans":
      return "&trans";
    case "none":
      return "&none";
    case "zen_unlock":
      return "&zen_unlock";
    case "kp":
      return `&kp ${decodeModifiedKeycode(param1)}`;
    case "zen_macro":
    case "mo":
    case "to":
    case "tog":
    case "sl":
      return `&${shortName} ${param1}`;
    case "mt":
      return `&mt ${decodeModifiedKeycode(param1)} ${decodeModifiedKeycode(param2)}`;
    case "lt":
      return `&lt ${param1} ${decodeModifiedKeycode(param2)}`;
    case "mkp":
      return `&mkp ${MOUSE_BTN_REVERSE.get(param1) ?? param1}`;
    case "bt":
      if (param1 === BT_CMD_VALUES.BT_SEL) return `&bt BT_SEL ${param2}`;
      return `&bt ${BT_CMD_REVERSE.get(param1) ?? param1}`;
    case "out":
      return `&out ${OUT_REVERSE.get(param1) ?? param1}`;
    default:
      return `&${name} ${param1} ${param2}`;
  }
}

// --- Wire framing -----------------------------------------------------------

function encodeFrame(command, payloadBytes) {
  const payload = payloadBytes ?? new Uint8Array(0);
  const frame = new Uint8Array(WIRE_HEADER_SIZE + payload.length);
  const view = new DataView(frame.buffer);
  view.setUint32(0, WIRE_MAGIC, true);
  frame[4] = WIRE_VERSION;
  frame[5] = command;
  view.setUint16(6, payload.length, true);
  frame.set(payload, WIRE_HEADER_SIZE);
  return frame;
}

// Matches ZEN_POINTER_SETTINGS_VERSION. Version 2 added the trackball
// rotation in byte 6 (version 1 left that byte reserved and zero); version 3
// added the auto-mouse settings, which have their own commands and so do not
// change the pointer payload at all.
const POINTER_SETTINGS_VERSION = 3;
const POINTER_SETTINGS_VERSION_WITH_ROTATION = 2;
const ROTATION_MIN = -45;
const ROTATION_MAX = 45;

function encodePointerPayload(settings) {
  const bytes = new Uint8Array(POINTER_PAYLOAD_SIZE);
  const view = new DataView(bytes.buffer);
  // Byte 0 tells the keyboard which fields this payload carries. Echo back
  // the version the keyboard itself reported: its validator rejects a payload
  // whose version it does not recognise, so announcing 2 to version-1
  // firmware would break every pointer write rather than just the new field.
  const version = settings.version ?? POINTER_SETTINGS_VERSION;
  bytes[0] = version;
  view.setUint16(1, settings.pointerSpeed, true);
  view.setUint16(3, settings.scrollSpeed, true);
  bytes[5] =
    (settings.invertX ? 1 : 0) | (settings.invertY ? 2 : 0) | (settings.invertScroll ? 4 : 0);
  if (version >= POINTER_SETTINGS_VERSION_WITH_ROTATION) {
    const degrees = Math.round(settings.rotationDegrees ?? 0);
    view.setInt8(6, Math.max(ROTATION_MIN, Math.min(ROTATION_MAX, degrees)));
  }
  return bytes;
}

function decodePointerPayload(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    version: bytes[0],
    pointerSpeed: view.getUint16(1, true),
    scrollSpeed: view.getUint16(3, true),
    invertX: (bytes[5] & 1) !== 0,
    invertY: (bytes[5] & 2) !== 0,
    invertScroll: (bytes[5] & 4) !== 0,
    rotationDegrees: bytes[0] >= POINTER_SETTINGS_VERSION_WITH_ROTATION ? view.getInt8(6) : 0,
  };
}

/** Matches include/zen_config_wire.h's ZEN_CONFIG_WIRE_AUTO_MOUSE_PAYLOAD_SIZE. */
function encodeAutoMousePayload(settings) {
  const bytes = new Uint8Array(AUTO_MOUSE_PAYLOAD_SIZE);
  const view = new DataView(bytes.buffer);
  bytes[0] = settings.version ?? POINTER_SETTINGS_VERSION;
  bytes[1] = settings.enabled ? 1 : 0;
  view.setUint16(2, settings.timeoutMs, true);
  view.setUint16(4, settings.idleMs, true);
  return bytes;
}

function decodeAutoMousePayload(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    version: bytes[0],
    enabled: bytes[1] !== 0,
    timeoutMs: view.getUint16(2, true),
    idleMs: view.getUint16(4, true),
  };
}

/** Matches include/zen_config_wire.h's ZEN_CONFIG_WIRE_BLE_PROFILES_PAYLOAD_SIZE.
 *
 * The count comes from the keyboard rather than being assumed here: ZMK
 * derives it from CONFIG_BT_MAX_PAIRED minus the split peripherals it
 * reserves, so it is a property of the firmware that is running. */
function decodeBleProfilesPayload(bytes) {
  const count = Math.min(bytes[0], BLE_PROFILES_MAX);
  const profiles = [];
  for (let i = 0; i < count; i++) {
    profiles.push({
      index: i,
      bonded: (bytes[2 + i] & 1) !== 0,
      connected: (bytes[2 + i] & 2) !== 0,
    });
  }
  return { count, activeIndex: bytes[1] === 0xff ? null : bytes[1], profiles };
}

const SIDE_NAMES = { 1: "left", 2: "right" };

/** Matches include/zen_config_wire.h's ZEN_CONFIG_WIRE_STATUS_PAYLOAD_SIZE layout. */
function decodeStatusPayload(bytes) {
  return {
    localBattery: bytes[0],
    peripheralBattery: bytes[1] === 1 ? bytes[2] : null,
    role: ROLE_NAMES[bytes[3]] ?? "unknown",
    connected: bytes[4] === 1,
    activeProfile: bytes[5] === 0xff ? null : bytes[5],
    transport: TRANSPORT_NAMES[bytes[6]] ?? null,
    // Added after the LCD build appeared. Firmware without it sends 7 bytes,
    // and reports null here; the caller infers the side from the role, which
    // is exact for that firmware because all of it is right-central.
    side: SIDE_NAMES[bytes[7]] ?? null,
    // Whether this firmware can be locked at all, which is the same question
    // as whether it has the unlock behavior to offer in the key editor.
    // Length rather than value: locked is false over the cable too.
    supportsLock: bytes.length > 8,
    // Added with the BLE carrier. Firmware without it cannot be reached over
    // Bluetooth at all, so there was nothing there to lock: absent means
    // unlocked. Describes this connection, not the keyboard -- the same
    // keyboard answers false over the cable and true over Bluetooth at the
    // same moment.
    locked: bytes[8] === 1,
  };
}

function encodeBindingEntry(name, param1, param2) {
  const entry = new Uint8Array(BINDING_SIZE);
  const nameBytes = new TextEncoder().encode(name).slice(0, BEHAVIOR_NAME_LEN - 1);
  entry.set(nameBytes, 0);
  const view = new DataView(entry.buffer);
  view.setUint32(BEHAVIOR_NAME_LEN, param1 >>> 0, true);
  view.setUint32(BEHAVIOR_NAME_LEN + 4, param2 >>> 0, true);
  return entry;
}

function decodeBindingEntry(bytes, offset) {
  const nameBytes = bytes.subarray(offset, offset + BEHAVIOR_NAME_LEN);
  const nulIndex = nameBytes.indexOf(0);
  const name = new TextDecoder().decode(nameBytes.subarray(0, nulIndex < 0 ? BEHAVIOR_NAME_LEN : nulIndex));
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, BINDING_SIZE);
  const param1 = view.getUint32(BEHAVIOR_NAME_LEN, true);
  const param2 = view.getUint32(BEHAVIOR_NAME_LEN + 4, true);
  return { name, param1, param2 };
}

// --- Transport ---------------------------------------------------------------

const BAUD_RATE = 115200;

// Same page, two ways to reach the keyboard. In a browser that is Web Serial;
// in the desktop shell it is a Rust-side port, because WKWebView has no
// navigator.serial and a menubar item has to keep polling with no window open.
// Both expose write / startReading / close, and everything below this line --
// framing, encoding, decoding -- is shared, so there is one implementation of
// the wire format rather than two that drift apart.

/** One combo slot, as CMD_GET_COMBO returns it and CMD_SET_COMBO takes it.
 *  The two share a layout so the app can read a slot, change one field and
 *  send it straight back. An empty slot has no keys and a null binding. */
function decodeComboPayload(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const slot = bytes[0];
  const count = bytes[1];
  const keyPositions = [];
  for (let i = 0; i < count && i < COMBO_MAX_KEYS; i++) {
    keyPositions.push(view.getUint16(8 + 2 * i, true));
  }
  const entry = decodeBindingEntry(bytes, 8 + 2 * COMBO_MAX_KEYS);
  return {
    slot,
    keyPositions,
    // 0 means every layer, which the app carries as null the way the keymap
    // file's parser does.
    layers: view.getUint32(2, true) === 0 ? null : layersFromMask(view.getUint32(2, true)),
    timeoutMs: view.getUint16(6, true),
    binding: count === 0 ? null : decodeBinding(entry.name, entry.param1, entry.param2),
  };
}

function layersFromMask(mask) {
  const layers = [];
  for (let i = 0; i < 32; i++) {
    if (mask & (1 << i)) layers.push(i);
  }
  return layers;
}

function maskFromLayers(layers) {
  if (!layers) return 0;
  return layers.reduce((mask, layer) => mask | (1 << layer), 0) >>> 0;
}

function encodeComboPayload(slot, combo) {
  const payload = new Uint8Array(COMBO_PAYLOAD_SIZE);
  const view = new DataView(payload.buffer);
  const keys = combo?.keyPositions ?? [];

  payload[0] = slot;
  payload[1] = keys.length;
  view.setUint32(2, maskFromLayers(combo?.layers ?? null), true);
  view.setUint16(6, combo?.timeoutMs ?? 0, true);
  for (let i = 0; i < keys.length && i < COMBO_MAX_KEYS; i++) {
    view.setUint16(8 + 2 * i, keys[i], true);
  }

  if (keys.length > 0) {
    const encoded = encodeBinding(combo.binding);
    if (!encoded) throw new Error(`この動作は送れません: ${combo.binding}`);
    payload.set(
      encodeBindingEntry(encoded.name, encoded.param1, encoded.param2),
      8 + 2 * COMBO_MAX_KEYS,
    );
  }
  return payload;
}


function decodeMacroPayload(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes[1];
  const steps = [];
  for (let i = 0; i < count && i < MACRO_MAX_STEPS; i++) {
    const at = 4 + i * MACRO_STEP_SIZE;
    steps.push({ op: bytes[at], value: view.getUint32(at + 4, true) });
  }
  return { slot: bytes[0], steps };
}

function encodeMacroPayload(slot, steps) {
  const payload = new Uint8Array(MACRO_PAYLOAD_SIZE);
  const view = new DataView(payload.buffer);
  payload[0] = slot;
  payload[1] = steps.length;
  steps.forEach((step, i) => {
    if (i >= MACRO_MAX_STEPS) return;
    const at = 4 + i * MACRO_STEP_SIZE;
    payload[at] = step.op;
    view.setUint32(at + 4, step.value >>> 0, true);
  });
  return payload;
}


/* Generated for ZEN; see src/zen_config_gatt_bridge.c in zmk-config-ZEN.
 * Deliberately not ZMK Studio's pair -- this carries ZEN1, not Studio's RPC. */
const ZEN_BLE_SERVICE_UUID = "00000000-55a1-42d7-82b0-5415b1f58764";
const ZEN_BLE_RPC_CHRC_UUID = "00000001-55a1-42d7-82b0-5415b1f58764";

class WebSerialTransport {
  constructor(port) {
    this.port = port;
    this.reader = null;
    this.writer = null;
    this.loop = null;
  }

  static supported() {
    return typeof navigator !== "undefined" && !!navigator.serial;
  }

  /** The keyboard, asking the browser's permission only when it has to.
   *
   * Chrome remembers the ports a site has been given and hands them back from
   * getPorts(), and opening one of those needs no gesture and no dialog. Going
   * straight to requestPort() meant the picker appeared on every single
   * connect, which for someone who plugs in daily is a dialog they dismiss
   * hundreds of times to pick the only entry in the list.
   *
   * A remembered port that will not open is the ordinary case, not an error:
   * the keyboard is unplugged, or another tab still holds it. Fall through to
   * the picker and let the browser say so. */
  static async request() {
    for (const known of await navigator.serial.getPorts()) {
      try {
        await known.open({ baudRate: BAUD_RATE });
        return new WebSerialTransport(known);
      } catch (error) {
        console.warn("remembered port would not open, asking instead:", error);
      }
    }

    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: BAUD_RATE });
    return new WebSerialTransport(port);
  }

  startReading(onChunk, onError) {
    this.writer = this.port.writable.getWriter();
    this.reader = this.port.readable.getReader();
    this.loop = (async () => {
      try {
        while (true) {
          const { value, done } = await this.reader.read();
          if (done) return;
          if (value) onChunk(value);
        }
      } catch (error) {
        onError(error);
      }
    })();
  }

  async write(bytes) {
    await this.writer.write(bytes);
  }

  async close() {
    try {
      this.reader?.cancel();
    } catch (_e) {
      // ignore
    }
    try {
      await this.loop;
    } catch (_e) {
      // ignore
    }
    try {
      this.writer?.releaseLock();
    } catch (_e) {
      // ignore
    }
    await this.port.close();
  }
}

/** The same ZEN1 conversation, over a GATT characteristic instead of a serial
 * port.
 *
 * Mirrors src/zen_config_gatt_bridge.c in zmk-config-ZEN. The protocol above
 * this class does not change at all: the firmware chunks its replies to fit
 * the link and the length header in the ZEN1 frame is what puts them back
 * together, exactly as it does for a stream of serial bytes. _ingest() is
 * already written for arbitrary chunk boundaries, so it needs nothing new.
 *
 * Why BLE is worth having next to USB: the keyboard can stay paired as a HID
 * device on the same connection, so it types while it is being edited. */
class WebBluetoothTransport {
  constructor(device, characteristic) {
    this.device = device;
    this.characteristic = characteristic;
    this.onChunk = null;
    this.onError = null;
    this.handleValue = null;
    this.handleDrop = null;
  }

  static supported() {
    return typeof navigator !== "undefined" && !!navigator.bluetooth;
  }

  /** The keyboard, via the browser's device chooser.
   *
   * The filter is the subtle part. ZMK does not put this service's UUID in
   * its advertising packet -- the only UUIDs there are HID and Battery -- so
   * filtering on the service alone finds nothing on macOS or Windows, where
   * Chrome matches filters against live advertisements only. Filtering on
   * the Battery Service instead picks the keyboard up, and optionalServices
   * grants access to the real one once connected. (On Linux it would work
   * either way: BlueZ caches a bonded device's GATT table and Chrome can
   * match against that. That difference, not a platform limitation, is why
   * ZMK Studio's own docs list BLE editing as Linux-only.)
   *
   * Filtering on the HID service would be the obvious thing to try and does
   * not work: Chrome's Web Bluetooth blocklist drops HID before the chooser
   * even opens. */
  static async request() {
    // Both filters match against live advertisement data, which means the
    // keyboard has to be advertising to be found at all.
    //
    // Filtering on the name instead would list a keyboard that is merely
    // paired, with no advertisement needed -- but those chooser entries come
    // from the OS pairing record rather than from a scan, and Chrome on
    // macOS refuses to open a GATT connection to one: "NetworkError /
    // Unsupported device.". Listed and unusable is worse than absent, so
    // there is no name filter here.
    //
    // ZMK stops advertising entirely while the selected profile is connected
    // (update_advertising() in zmk/app/src/ble.c), so a keyboard in normal
    // use is invisible. Pressing the unlock key on it starts a short
    // advertising window; that is what makes it findable, and it is why the
    // unlock key has to be pressed before connecting rather than after.
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [ZEN_BLE_SERVICE_UUID] }, { services: ["battery_service"] }],
      optionalServices: [ZEN_BLE_SERVICE_UUID],
    });

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(ZEN_BLE_SERVICE_UUID);
    const characteristic = await service.getCharacteristic(ZEN_BLE_RPC_CHRC_UUID);

    return new WebBluetoothTransport(device, characteristic);
  }

  startReading(onChunk, onError) {
    this.onChunk = onChunk;
    this.onError = onError;

    this.handleValue = (event) => {
      const v = event.target.value;
      onChunk(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    };
    this.characteristic.addEventListener("characteristicvaluechanged", this.handleValue);

    // A keyboard that goes out of range leaves a request waiting forever
    // otherwise: nothing else on this transport ever errors.
    this.handleDrop = () => onError(new Error("Bluetooth connection lost"));
    this.device.addEventListener("gattserverdisconnected", this.handleDrop);

    this.characteristic.startNotifications().catch(onError);
  }

  /** One request, in pieces small enough that any link can carry them.
   *
   * 20 bytes is what the smallest possible ATT MTU leaves, and the browser
   * offers no way to ask what the link actually negotiated. Writing more than
   * the MTU allows would make the browser attempt a long write, which this
   * firmware refuses -- CONFIG_BT_ATT_PREPARE_COUNT is 0, so there is nowhere
   * to queue one. Requests are at most a few dozen bytes and are rare next to
   * replies, so chunking them conservatively costs nothing worth measuring. */
  async write(bytes) {
    for (let offset = 0; offset < bytes.length; offset += 20) {
      await this.characteristic.writeValueWithResponse(bytes.slice(offset, offset + 20));
    }
  }

  async close() {
    if (this.handleValue) {
      this.characteristic.removeEventListener("characteristicvaluechanged", this.handleValue);
    }
    if (this.handleDrop) {
      this.device.removeEventListener("gattserverdisconnected", this.handleDrop);
    }
    try {
      await this.characteristic.stopNotifications();
    } catch (_e) {
      // The link may already be gone, which is the usual way this is reached.
    }
    this.device.gatt?.disconnect();
  }
}

class TauriTransport {
  constructor(invoke, path) {
    this.invoke = invoke;
    this.path = path;
    this.running = false;
    this.loop = null;
  }

  static supported() {
    // Test for the thing we actually call, not just for "is this Tauri" --
    // window.__TAURI__ only exists when withGlobalTauri is on, and without a
    // bundler there is no @tauri-apps/api import to fall back to.
    return typeof window !== "undefined" && typeof window.__TAURI__?.core?.invoke === "function";
  }

  static async request() {
    const { invoke } = window.__TAURI__.core;
    const ports = await invoke("list_ports");
    if (ports.length === 0) {
      throw new Error("キーボードが見つかりません。USBで接続してください");
    }
    // One CDC-ACM port is the normal case. More than one means another serial
    // device is plugged in too, so ask rather than guess wrong.
    const chosen = ports.length === 1 ? ports[0] : await pickPort(ports);
    await invoke("open_port", { path: chosen.path, baudRate: BAUD_RATE });
    return new TauriTransport(invoke, chosen.path);
  }

  startReading(onChunk, onError) {
    this.running = true;
    this.loop = (async () => {
      while (this.running) {
        try {
          // Returns empty on timeout, which is just an idle port.
          const chunk = await this.invoke("read_port", { timeoutMs: 50 });
          if (chunk.length > 0) onChunk(new Uint8Array(chunk));
        } catch (error) {
          if (this.running) onError(new Error(String(error)));
          return;
        }
      }
    })();
  }

  async write(bytes) {
    await this.invoke("write_port", { data: Array.from(bytes) });
  }

  async close() {
    this.running = false;
    try {
      await this.loop;
    } catch (_e) {
      // ignore
    }
    await this.invoke("close_port");
  }
}

// Replaced by the app shell with a real chooser; the plain fallback keeps the
// browser build from depending on anything the desktop shell provides.
let pickPort = async (ports) => ports[0];
function setPortPicker(fn) {
  pickPort = fn;
}

function activeTransportClass() {
  if (TauriTransport.supported()) return TauriTransport;
  if (WebSerialTransport.supported()) return WebSerialTransport;
  return null;
}

/** The keyboard said nothing at all, as opposed to answering "no" or "unknown
 * command". Worth telling apart: connect() falls back for a half that has no
 * keymap of its own, which is a real answer, and that fallback must not
 * swallow a dead link as if it were one. */
class DeviceNotAnsweringError extends Error {
  constructor() {
    super("Timed out waiting for device response");
    this.name = "DeviceNotAnsweringError";
  }
}

class ZenConfigClient {
  constructor(transport) {
    this.transport = transport;
    this.rxBuffer = new Uint8Array(0);
    this.pending = null; // { resolve, reject, expectedCommand }
  }

  /** @p Preferred names the carrier to use. Left out, the best one this
   *  browser offers is chosen, which is the cable: it needs no pairing and no
   *  chooser dance, so it stays the default. */
  static async requestAndOpen(Preferred) {
    const Transport = Preferred || activeTransportClass();
    if (!Transport) {
      throw new Error("このブラウザはWeb Serialに対応していません（Chrome/Edgeをお使いください）");
    }
    const transport = await Transport.request();
    const client = new ZenConfigClient(transport);
    transport.startReading(
      (chunk) => client._ingest(chunk),
      (error) => {
        if (client.pending) {
          client.pending.reject(error);
          client.pending = null;
        }
      },
    );
    return client;
  }

  async close() {
    await this.transport.close();
  }

  _ingest(chunk) {
    const merged = new Uint8Array(this.rxBuffer.length + chunk.length);
    merged.set(this.rxBuffer, 0);
    merged.set(chunk, this.rxBuffer.length);
    this.rxBuffer = merged;

    while (true) {
      const magicIndex = this._findMagic();
      if (magicIndex < 0) {
        // Keep at most the last 3 bytes — a partial magic could be split
        // across reads.
        if (this.rxBuffer.length > 3) {
          this.rxBuffer = this.rxBuffer.slice(this.rxBuffer.length - 3);
        }
        return;
      }
      if (magicIndex > 0) {
        this.rxBuffer = this.rxBuffer.slice(magicIndex);
      }
      if (this.rxBuffer.length < WIRE_HEADER_SIZE) return;

      const view = new DataView(this.rxBuffer.buffer, this.rxBuffer.byteOffset, WIRE_HEADER_SIZE);
      const payloadLen = view.getUint16(6, true);
      const frameSize = WIRE_HEADER_SIZE + payloadLen;
      if (this.rxBuffer.length < frameSize) return;

      const command = this.rxBuffer[5];
      const payload = this.rxBuffer.slice(WIRE_HEADER_SIZE, frameSize);
      this.rxBuffer = this.rxBuffer.slice(frameSize);
      this._dispatchResponse(command, payload);
    }
  }

  _findMagic() {
    for (let i = 0; i + 4 <= this.rxBuffer.length; i++) {
      const view = new DataView(this.rxBuffer.buffer, this.rxBuffer.byteOffset + i, 4);
      if (view.getUint32(0, true) === WIRE_MAGIC) return i;
    }
    return -1;
  }

  _dispatchResponse(command, payload) {
    if (!this.pending) return;
    if (command !== (this.pending.expectedCommand | RESPONSE_BIT)) return;

    const status = payload[0];
    const data = payload.slice(1);
    const { resolve } = this.pending;
    this.pending = null;
    resolve({ status, statusText: STATUS[status] ?? "unknown status", data });
  }

  /** Sends one request and waits for its matching response. Half-duplex —
   * only one request may be in flight at a time (matches the firmware's own
   * single-threaded bridge). */
  async request(command, payloadBytes) {
    if (this.pending) {
      throw new Error("A request is already in flight");
    }

    const responsePromise = new Promise((resolve, reject) => {
      this.pending = { resolve, reject, expectedCommand: command };
    });

    let timer;
    // However this ends, the request is over. Leaving `pending` set wedged the
    // client for the rest of the session: the timeout below cleared nothing,
    // so every later call reported "a request is already in flight" instead of
    // the silence that actually caused it, and the real error never surfaced.
    try {
      await this.transport.write(encodeFrame(command, payloadBytes));
      const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new DeviceNotAnsweringError()), 3000);
      });
      return await Promise.race([responsePromise, timeout]);
    } finally {
      clearTimeout(timer);
      this.pending = null;
    }
  }

  async getPointerSettings() {
    const { status, data } = await this.request(CMD.GET_POINTER);
    if (status !== 0) throw new Error(`GET_POINTER failed: ${STATUS[status]}`);
    return decodePointerPayload(data);
  }

  async getStatus() {
    const { status, data } = await this.request(CMD.GET_STATUS);
    if (status !== 0) throw new Error(`GET_STATUS failed: ${STATUS[status]}`);
    return decodeStatusPayload(data);
  }

  async setPointerSettings(settings) {
    const { status } = await this.request(CMD.SET_POINTER, encodePointerPayload(settings));
    if (status !== 0) throw new Error(`SET_POINTER failed: ${STATUS[status]}`);
  }

  async savePointerSettings() {
    const { status } = await this.request(CMD.SAVE_POINTER);
    if (status !== 0) throw new Error(`SAVE_POINTER failed: ${STATUS[status]}`);
  }

  async resetPointerSettings() {
    const { status, data } = await this.request(CMD.RESET_POINTER);
    if (status !== 0) throw new Error(`RESET_POINTER failed: ${STATUS[status]}`);
    return decodePointerPayload(data);
  }

  /** Auto-mouse settings, or a throw on firmware that predates them. They
   * share a settings record with the pointer settings, so savePointerSettings()
   * and resetPointerSettings() cover these too. */
  async getAutoMouse() {
    const { status, data } = await this.request(CMD.GET_AUTO_MOUSE);
    if (status !== 0) throw new Error(`GET_AUTO_MOUSE failed: ${STATUS[status]}`);
    return decodeAutoMousePayload(data);
  }

  async setAutoMouse(settings) {
    const { status } = await this.request(CMD.SET_AUTO_MOUSE, encodeAutoMousePayload(settings));
    if (status !== 0) throw new Error(`SET_AUTO_MOUSE failed: ${STATUS[status]}`);
  }

  async getKeymapMeta() {
    const { status, data } = await this.request(CMD.GET_KEYMAP_META);
    if (status !== 0) throw new Error(`GET_KEYMAP_META failed: ${STATUS[status]}`);
    const layerCount = data[0];
    const view = new DataView(data.buffer, data.byteOffset + 1, 2);
    const keyPositionCount = view.getUint16(0, true);
    const layerIds = Array.from(data.slice(3, 3 + layerCount));
    return { layerCount, keyPositionCount, layerIds };
  }

  async getLayer(layerId, keyPositionCount) {
    const { status, data } = await this.request(CMD.GET_LAYER, new Uint8Array([layerId]));
    if (status !== 0) throw new Error(`GET_LAYER failed: ${STATUS[status]}`);
    const bindings = [];
    for (let i = 0; i < keyPositionCount; i++) {
      bindings.push(decodeBindingEntry(data, i * BINDING_SIZE));
    }
    return bindings;
  }

  async setBinding(layerId, keyPosition, name, param1, param2) {
    const payload = new Uint8Array(1 + 2 + BINDING_SIZE);
    payload[0] = layerId;
    new DataView(payload.buffer).setUint16(1, keyPosition, true);
    payload.set(encodeBindingEntry(name, param1, param2), 3);

    const { status } = await this.request(CMD.SET_BINDING, payload);
    if (status !== 0) throw new Error(`SET_BINDING failed: ${STATUS[status]}`);
  }

  async saveKeymap() {
    const { status } = await this.request(CMD.SAVE_KEYMAP);
    if (status !== 0) throw new Error(`SAVE_KEYMAP failed: ${STATUS[status]}`);
  }

  /** The keyboard's Bluetooth profiles, or a throw if this firmware has none
   * (an older build answers "unknown command"; a split peripheral answers
   * "not supported"). */
  async getBleProfiles() {
    const { status, data } = await this.request(CMD.GET_BLE_PROFILES);
    if (status !== 0) throw new Error(`GET_BLE_PROFILES failed: ${STATUS[status]}`);
    return decodeBleProfilesPayload(data);
  }

  /** Runs one profile action and returns the profile list as it is afterwards,
   * so the caller never has to guess what changed. */
  async bleAction(action, index = 0) {
    const { status, data } = await this.request(CMD.BLE_ACTION, new Uint8Array([action, index]));
    if (status !== 0) throw new Error(`BLE_ACTION failed: ${STATUS[status]}`);
    return decodeBleProfilesPayload(data);
  }

  async discardKeymap() {
    const { status } = await this.request(CMD.DISCARD_KEYMAP);
    if (status !== 0) throw new Error(`DISCARD_KEYMAP failed: ${STATUS[status]}`);
  }

  /** Throw the saved keymap away, so the keyboard comes back on the one built
   *  into the firmware. Unlike discardKeymap(), which only drops edits that
   *  were never saved. Older firmware answers ERR_NOT_SUPPORTED. */
  async resetKeymap() {
    const { status } = await this.request(CMD.RESET_KEYMAP);
    if (status !== 0) throw new Error(`RESET_KEYMAP failed: ${STATUS[status]}`);
  }

  /** How many editable combo slots this firmware has, or null when it was
   *  built without them -- which is every shipping build so far. The app uses
   *  null to mean "edit the keymap file instead". */
  async getComboMeta() {
    const { status, data } = await this.request(CMD.GET_COMBO_META);
    if (status !== 0) return null;
    return { slots: data[0], maxKeys: data[1], wireMaxKeys: data[2] };
  }

  async getCombo(slot) {
    const { status, data } = await this.request(CMD.GET_COMBO, new Uint8Array([slot]));
    if (status !== 0) throw new Error(`GET_COMBO failed: ${STATUS[status]}`);
    return decodeComboPayload(data);
  }

  /** combo === null empties the slot. The change takes effect at once but is
   *  only in RAM until saveCombos(). */
  async setCombo(slot, combo) {
    const { status } = await this.request(CMD.SET_COMBO, encodeComboPayload(slot, combo));
    if (status !== 0) throw new Error(`SET_COMBO failed: ${STATUS[status]}`);
  }

  async saveCombos() {
    const { status } = await this.request(CMD.SAVE_COMBO);
    if (status !== 0) throw new Error(`SAVE_COMBO failed: ${STATUS[status]}`);
  }

  /** Empties every slot and drops the saved copy, so the keyboard comes back
   *  on the combos built into the firmware. */
  async resetCombos() {
    const { status } = await this.request(CMD.RESET_COMBO);
    if (status !== 0) throw new Error(`RESET_COMBO failed: ${STATUS[status]}`);
  }

  /** How many macro slots this firmware has, or null when it was built
   *  without them. */
  async getMacroMeta() {
    const { status, data } = await this.request(CMD.GET_MACRO_META);
    if (status !== 0) return null;
    return { slots: data[0], maxSteps: data[1], wireMaxSteps: data[2] };
  }

  async getMacro(slot) {
    const { status, data } = await this.request(CMD.GET_MACRO, new Uint8Array([slot]));
    if (status !== 0) throw new Error(`GET_MACRO failed: ${STATUS[status]}`);
    return decodeMacroPayload(data);
  }

  /** An empty step list clears the slot. The firmware refuses a macro that
   *  would leave a key held down, which comes back as "invalid payload". */
  async setMacro(slot, steps) {
    const { status } = await this.request(CMD.SET_MACRO, encodeMacroPayload(slot, steps));
    if (status !== 0) throw new Error(`SET_MACRO failed: ${STATUS[status]}`);
  }

  async saveMacros() {
    const { status } = await this.request(CMD.SAVE_MACRO);
    if (status !== 0) throw new Error(`SAVE_MACRO failed: ${STATUS[status]}`);
  }

  async resetMacros() {
    const { status } = await this.request(CMD.RESET_MACRO);
    if (status !== 0) throw new Error(`RESET_MACRO failed: ${STATUS[status]}`);
  }
}

/**
 * Haptics.js
 * Hardware vibration and tactile feedback system for Space Saboteurs.
 * Designed for mobile web browsers and Android Capacitor/PWA packaging.
 */

export class Haptics {
  static isSupported() {
    return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  }

  static vibrate(pattern) {
    if (!this.isSupported()) return;
    try {
      navigator.vibrate(pattern);
    } catch (e) {
      // Ignored if user permission or browser policy denies vibration
    }
  }

  // Micro-tactile feedback for button clicks & joystick touches
  static tap() {
    this.vibrate(18);
  }

  // Intermediate step completed in a minigame (e.g. connecting a wire, dialing frequency)
  static taskStep() {
    this.vibrate(32);
  }

  // Full minigame completion double-pulse
  static taskSuccess() {
    this.vibrate([40, 50, 80]);
  }

  // Rhythmic heartbeat thump when a saboteur is lurking nearby in the shadows
  static heartbeat() {
    this.vibrate([55, 75, 45]);
  }

  // Emergency sabotage alarm pulses
  static alarm() {
    this.vibrate([120, 60, 120, 60, 220]);
  }

  // Heavy visceral impact on kill or elimination
  static kill() {
    this.vibrate([180, 80, 260]);
  }

  // Gentle buzz for meeting called / chat received
  static notification() {
    this.vibrate([60, 40, 60]);
  }
}

export default Haptics;

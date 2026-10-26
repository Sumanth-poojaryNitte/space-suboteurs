/**
 * TouchControls.js
 * High-performance, ergonomic mobile touch control system for Space Saboteurs.
 *
 * Features:
 * - Dynamic/Floating Virtual Joystick with radial dead zone and cubic easing.
 * - Multi-touch isolation: tracks touch identifiers so moving and tapping actions
 *   never interfere with each other.
 * - Haptic feedback (subtle vibrations on supported devices).
 * - Immediate touchstart dispatch (zero 300ms tap delay).
 * - Automatic reset on touch cancel, touch end, or window blur (no stuck buttons/movement).
 * - Responsive layout adaptation for portrait and landscape orientations.
 * - Mouse fallback for desktop browser testing.
 */

export class TouchControls {
  constructor(options = {}) {
    this.options = {
      deadZone: 0.12,          // 12% radial dead zone to prevent drift
      maxRadius: 55,           // Maximum joystick travel in px
      dynamicPosition: true,   // Floats to where the thumb touches on the left side
      haptics: true,           // Vibrate on button press if supported
      ...options,
    };

    this.enabled = true;
    this.visible = false;
    this.isDragging = false;
    this.touchId = null;

    // Movement vector normalized to [-1, 1]
    this.movement = { x: 0, y: 0 };

    // Joystick anchor coordinates
    this.origin = { x: 0, y: 0 };
    this.currentPos = { x: 0, y: 0 };

    // DOM references
    this.container = null;
    this.joystickZone = null;
    this.joystickBase = null;
    this.joystickStick = null;

    // Callbacks
    this.onActionPress = options.onActionPress || null;

    // Bound handlers for clean removal
    this._handleTouchStart = this._handleTouchStart.bind(this);
    this._handleTouchMove = this._handleTouchMove.bind(this);
    this._handleTouchEnd = this._handleTouchEnd.bind(this);
    this._handleMouseDown = this._handleMouseDown.bind(this);
    this._handleMouseMove = this._handleMouseMove.bind(this);
    this._handleMouseUp = this._handleMouseUp.bind(this);
    this._handleWindowBlur = this._handleWindowBlur.bind(this);
    this._handleResize = this._handleResize.bind(this);

    this._mouseTracking = false;
  }

  /**
   * Initialize and mount the touch controls into the DOM.
   */
  init(containerEl) {
    if (this.container) {
      return;
    }

    this.container = containerEl || document.getElementById("touch-controls");
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.id = "touch-controls";
      document.body.appendChild(this.container);
    }

    this._buildDOM();
    this._attachEvents();
    this._updateDefaultPosition();
  }

  _buildDOM() {
    this.container.innerHTML = `
      <div id="touch-joystick-zone" class="touch-joystick-zone">
        <div id="touch-joystick-base" class="touch-joystick-base">
          <div class="joystick-ring"></div>
          <div class="joystick-crosshair-h"></div>
          <div class="joystick-crosshair-v"></div>
          <div id="touch-joystick-stick" class="touch-joystick-stick">
            <div class="joystick-stick-core"></div>
          </div>
        </div>
      </div>
    `;

    this.joystickZone = this.container.querySelector("#touch-joystick-zone");
    this.joystickBase = this.container.querySelector("#touch-joystick-base");
    this.joystickStick = this.container.querySelector("#touch-joystick-stick");
  }

  _attachEvents() {
    if (!this.joystickZone) return;

    // Touch events for mobile
    this.joystickZone.addEventListener("touchstart", this._handleTouchStart, { passive: false });
    window.addEventListener("touchmove", this._handleTouchMove, { passive: false });
    window.addEventListener("touchend", this._handleTouchEnd, { passive: false });
    window.addEventListener("touchcancel", this._handleTouchEnd, { passive: false });

    // Mouse events for desktop/emulator testing
    this.joystickZone.addEventListener("mousedown", this._handleMouseDown);
    window.addEventListener("mousemove", this._handleMouseMove);
    window.addEventListener("mouseup", this._handleMouseUp);

    // Safeguards
    window.addEventListener("blur", this._handleWindowBlur);
    window.addEventListener("resize", this._handleResize);
    window.addEventListener("orientationchange", this._handleResize);
  }

  _updateDefaultPosition() {
    if (!this.joystickBase) return;

    // Default anchor: bottom-left offset (taking safe areas into account)
    const baseWidth = this.joystickBase.offsetWidth || 130;
    const baseHeight = this.joystickBase.offsetHeight || 130;
    const paddingLeft = Math.max(24, parseInt(getComputedStyle(document.documentElement).getPropertyValue("--sat") || "0", 10) + 20);
    const paddingBottom = Math.max(28, parseInt(getComputedStyle(document.documentElement).getPropertyValue("--sab") || "0", 10) + 24);

    const defaultX = paddingLeft + baseWidth / 2;
    const defaultY = window.innerHeight - paddingBottom - baseHeight / 2;

    this.origin = { x: defaultX, y: defaultY };
    this.currentPos = { ...this.origin };

    this.joystickBase.style.left = `${defaultX}px`;
    this.joystickBase.style.top = `${defaultY}px`;
    this.joystickBase.classList.remove("active", "floating");
  }

  _handleTouchStart(e) {
    if (!this.enabled || !this.visible) return;

    // If already tracking a joystick touch, ignore additional touches (multitouch)
    if (this.touchId !== null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      // Only capture touches on the left 50% of the screen
      if (touch.clientX < window.innerWidth * 0.52) {
        e.preventDefault();
        this.touchId = touch.identifier;
        this.isDragging = true;

        if (this.options.dynamicPosition) {
          // Floating joystick: place base right under the player's thumb
          this.origin = { x: touch.clientX, y: touch.clientY };
          this.joystickBase.style.left = `${this.origin.x}px`;
          this.joystickBase.style.top = `${this.origin.y}px`;
          this.joystickBase.classList.add("floating");
        }

        this.joystickBase.classList.add("active");
        this._updateMovement(touch.clientX, touch.clientY);
        this._triggerHaptic(10);
        break;
      }
    }
  }

  _handleTouchMove(e) {
    if (!this.isDragging || this.touchId === null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.touchId) {
        e.preventDefault();
        this._updateMovement(touch.clientX, touch.clientY);
        break;
      }
    }
  }

  _handleTouchEnd(e) {
    if (this.touchId === null) return;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.touchId) {
        this._resetJoystick();
        break;
      }
    }
  }

  _handleMouseDown(e) {
    if (!this.enabled || !this.visible) return;
    if (e.button !== 0) return; // Left click only

    this._mouseTracking = true;
    this.isDragging = true;

    if (this.options.dynamicPosition) {
      this.origin = { x: e.clientX, y: e.clientY };
      this.joystickBase.style.left = `${this.origin.x}px`;
      this.joystickBase.style.top = `${this.origin.y}px`;
      this.joystickBase.classList.add("floating");
    }

    this.joystickBase.classList.add("active");
    this._updateMovement(e.clientX, e.clientY);
  }

  _handleMouseMove(e) {
    if (!this._mouseTracking || !this.isDragging) return;
    this._updateMovement(e.clientX, e.clientY);
  }

  _handleMouseUp(e) {
    if (this._mouseTracking) {
      this._mouseTracking = false;
      this._resetJoystick();
    }
  }

  _handleWindowBlur() {
    this._resetJoystick();
  }

  _handleResize() {
    this._updateDefaultPosition();
  }

  /**
   * Compute normalized vector, dead zone, and visual stick position.
   */
  _updateMovement(clientX, clientY) {
    const dx = clientX - this.origin.x;
    const dy = clientY - this.origin.y;
    const dist = Math.hypot(dx, dy);

    const maxR = this.options.maxRadius;
    const deadZonePx = maxR * this.options.deadZone;

    if (dist <= deadZonePx) {
      this.movement = { x: 0, y: 0 };
      if (this.joystickStick) {
        this.joystickStick.style.transform = "translate(0px, 0px)";
      }
      return;
    }

    // Normalized angle
    const angle = Math.atan2(dy, dx);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Clamped visual stick displacement
    const clampedDist = Math.min(dist, maxR);
    const stickX = cos * clampedDist;
    const stickY = sin * clampedDist;

    if (this.joystickStick) {
      this.joystickStick.style.transform = `translate(${stickX.toFixed(1)}px, ${stickY.toFixed(1)}px)`;
    }

    // Smooth speed calculation (from deadZone up to maxR)
    const normalizedDist = Math.min(1.0, (dist - deadZonePx) / (maxR - deadZonePx));
    // Apply slight cubic response curve for finer low-speed micro adjustments
    const speed = Math.pow(normalizedDist, 1.15);

    this.movement = {
      x: Number((cos * speed).toFixed(3)),
      y: Number((sin * speed).toFixed(3)),
    };
  }

  _resetJoystick() {
    this.isDragging = false;
    this.touchId = null;
    this._mouseTracking = false;
    this.movement = { x: 0, y: 0 };

    if (this.joystickStick) {
      this.joystickStick.style.transform = "translate(0px, 0px)";
    }

    if (this.joystickBase) {
      this.joystickBase.classList.remove("active");
      if (this.options.dynamicPosition) {
        // Return smoothly to default resting position
        this._updateDefaultPosition();
      }
    }
  }

  _triggerHaptic(ms = 15) {
    if (this.options.haptics && typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch {}
    }
  }

  /**
   * Helper to attach fast, delay-free touch handlers to action buttons.
   * Prevents 300ms mobile tap delay and suppresses duplicate synthetic click events.
   */
  bindActionButton(buttonEl, callback) {
    if (!buttonEl) return;

    let touchStartedHere = false;
    let lastTouchEndTime = 0;

    const onStart = (e) => {
      touchStartedHere = true;
      buttonEl.classList.add("touch-pressed");
      this._triggerHaptic(18);
    };

    const onEnd = (e) => {
      if (touchStartedHere) {
        touchStartedHere = false;
        lastTouchEndTime = Date.now();
        buttonEl.classList.remove("touch-pressed");
        if (callback && !buttonEl.disabled) {
          callback(e);
        }
      }
    };

    const onCancel = () => {
      touchStartedHere = false;
      buttonEl.classList.remove("touch-pressed");
    };

    buttonEl.addEventListener("touchstart", onStart, { passive: true });
    buttonEl.addEventListener("touchend", onEnd, { passive: true });
    buttonEl.addEventListener("touchcancel", onCancel, { passive: true });

    // Also support normal click as fallback for desktop (mouse)
    buttonEl.addEventListener("click", (e) => {
      // Ignore synthesized ghost click fired after touchend
      if (Date.now() - lastTouchEndTime < 500) {
        e.preventDefault();
        return;
      }
      if (callback && !buttonEl.disabled) {
        callback(e);
      }
    });
  }

  /**
   * Get the current normalized movement vector {x, y}.
   */
  getMovementVector() {
    if (!this.enabled || !this.visible) {
      return { x: 0, y: 0 };
    }
    return this.movement;
  }

  show() {
    this.visible = true;
    if (this.container) {
      this.container.classList.add("active");
      this.container.style.display = "block";
    }
    this._updateDefaultPosition();
  }

  hide() {
    this.visible = false;
    this._resetJoystick();
    if (this.container) {
      this.container.classList.remove("active");
      this.container.style.display = "none";
    }
  }

  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (!this.enabled) {
      this._resetJoystick();
    }
  }

  setDynamicPosition(enabled) {
    this.options.dynamicPosition = !!enabled;
    this._updateDefaultPosition();
  }

  destroy() {
    this._resetJoystick();
    if (this.joystickZone) {
      this.joystickZone.removeEventListener("touchstart", this._handleTouchStart);
    }
    window.removeEventListener("touchmove", this._handleTouchMove);
    window.removeEventListener("touchend", this._handleTouchEnd);
    window.removeEventListener("touchcancel", this._handleTouchEnd);
    window.removeEventListener("mousemove", this._handleMouseMove);
    window.removeEventListener("mouseup", this._handleMouseUp);
    window.removeEventListener("blur", this._handleWindowBlur);
    window.removeEventListener("resize", this._handleResize);
    window.removeEventListener("orientationchange", this._handleResize);

    if (this.container && this.container.parentNode) {
      this.container.parentNode.removeChild(this.container);
    }
  }
}

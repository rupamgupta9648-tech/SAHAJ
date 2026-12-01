# SAHAJ Responsive Design Optimization

**Date:** 2026-12-01

## Changes

- The header now wraps its language selector through 480 px, keeps the brand
  and Settings control together, and gives language buttons 48 px minimum
  height.
- Shared containers and cards can shrink within flex and grid layouts. Long
  reminder and message text wraps instead of forcing the page wider.
- Button SVGs now use a consistent 20 px size. This prevents intrinsic SVG
  dimensions from making reminder-form buttons excessively tall.
- Preference checkboxes retain a 24 px control size inside their larger
  full-row label targets.
- Reminder, history, and preferences screens use more of the available
  desktop width while keeping voice and reading content at a comfortable
  measure. Responsive grids use shrink-safe minimums.
- Modals use safe-area padding, a bounded height, and contained internal
  scrolling. The fixed navigation and main-content clearance account for
  iOS safe-area insets.
- The viewport declaration enables safe-area sizing without disabling user
  zoom. Existing focus-visible and reduced-motion behavior is preserved.
- Horizontal overflow is no longer hidden on `body`; layout issues remain
  measurable instead of being masked.

## Verification

- Browser viewport sweep covered **13 widths** (320, 360, 375, 390, 430, 480,
  600, 768, 820, 1024, 1280, 1440, and 1920 CSS px) across Home, Voice,
  Reminders, History, Preferences, Help, and Read Aloud: **91 route/width
  combinations, no horizontal overflow**.
- At 320 px, the reminder modal stayed within the viewport and used internal
  vertical scrolling for its content. Its text inputs and primary controls
  remained touch-sized; button icons rendered at 20 px rather than intrinsic
  SVG dimensions.
- Browser inspection found no visible interactive target under 44 px among
  rendered buttons, links, and non-checkbox form controls. Preference
  checkboxes are 24 px and have full-row labels.
- Keyboard Tab navigation focused the current screen heading with a visible
  solid focus outline.
- Responsive regression tests: **5 passed**.
- Full `npm test`: **100 passed, 0 failed, 0 skipped**.
- JavaScript syntax checks and `git diff --check` passed.

The browser check used desktop Chromium viewport resizing, not physical Android
or iOS hardware. A cache-busting probe encountered a blocked Google Fonts
stylesheet request; the app retains its existing system-font fallbacks. Actual
device safe-area, screen-reader, and touch hardware behavior should still be
checked on target devices before release.

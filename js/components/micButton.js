import { icons } from '../icons.js';
import { escapeHTML } from '../utils.js';

/**
 * Renders the central SAHAJ microphone component with concentric lavender rings
 * and state-aware icon/class ('idle' | 'listening' | 'processing' | 'success' | 'error').
 */
export function renderMicButton({ state = 'idle', ariaLabel = 'Tap and speak', id = 'central-mic-btn', disabled = false } = {}) {
  const stateClass = `is-${state}`;
  let innerIcon = icons.mic;
  if (state === 'success') innerIcon = icons.check;
  else if (state === 'error') innerIcon = icons.alertCircle;

  return `
    <div class="mic-stage ${stateClass}" data-mic-state="${escapeHTML(state)}">
      <span class="mic-ring mic-ring-outer" aria-hidden="true"></span>
      <span class="mic-ring mic-ring-mid" aria-hidden="true"></span>
      <span class="mic-ring mic-ring-inner" aria-hidden="true"></span>
      <button
        type="button"
        id="${escapeHTML(id)}"
        class="mic-button"
        aria-label="${escapeHTML(ariaLabel)}"
        ${disabled ? 'disabled' : ''}
      >
        ${innerIcon}
      </button>
    </div>
  `;
}

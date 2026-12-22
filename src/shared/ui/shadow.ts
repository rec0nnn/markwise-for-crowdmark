// The design system as one CSS string, for the panels Markwise injects into Crowdmark. They are
// plain DOM inside shadow roots (so styles can't leak either way), so they can't link a stylesheet:
// each one puts SHADOW_CSS in a <style> and wraps its content in an element with class "mw-root".
// Tokens resolve on :host, which stays light (Crowdmark's pages are light only).

import tokens from './tokens.css?inline';
import components from './components.css?inline';

export const SHADOW_CSS = `:host { all: initial; }\n${tokens}\n${components}`;

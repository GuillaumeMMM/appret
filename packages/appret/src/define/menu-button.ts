import { defineElement } from "../shared/element.js";
import { MenuButtonElement } from "../menu-button/index.js";

declare global {
  interface HTMLElementTagNameMap {
    "appret-menu-button": MenuButtonElement;
  }
}

defineElement("appret-menu-button", MenuButtonElement);

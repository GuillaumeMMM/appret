import type { MenuTarget } from "../menu/controller.js";
import { MenuElement } from "../menu/element.js";
import {
  closestElementOfType,
  enumAttribute,
  HTMLElementBase,
} from "../shared/element.js";
import {
  MenuButtonController,
  type MenuButtonControllerConfig,
} from "./controller.js";

type MenuButtonParts = {
  menu?: MenuButtonControllerConfig["menu"];
  button?: MenuButtonControllerConfig["button"];
  menuController?: MenuTarget;
};

export class MenuButtonElement extends HTMLElementBase {
  static observedAttributes = ["visibility"];
  #controller?: MenuButtonController;
  #parts?: MenuButtonParts;
  #observer = new MutationObserver(() => this.#onMutation());
  #awaitedElements = new Set<string>();

  connectedCallback() {
    this.#observer.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-appret-part"],
    });

    //  connectedCallback can be called before the browser has finished parsing HTML
    //  In that case defer the initialization
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => this.#init(), {
        once: true,
      });
    } else {
      this.#init();
    }
  }

  attributeChangedCallback() {
    this.#synchronize({ attributesChanged: true });
  }

  #onMutation() {
    this.#synchronize();
  }

  #synchronize(
    { attributesChanged } = {
      attributesChanged: false,
    },
  ) {
    if (!this.isConnected || document.readyState === "loading") {
      return;
    }

    const parts = this.#getParts();

    if (!parts.menu || !parts.button) {
      return;
    }

    if (!this.#controller) {
      this.#init();
      return;
    }

    if (!attributesChanged && areSameParts(parts, this.#parts!)) {
      //  No significant change
      return;
    }

    try {
      this.#controller.update({ ...parts, ...this.#getAttributeConfig() });
    } catch (error) {
      console.warn("Appret menu button: ignored an invalid change.", error);
      return;
    }
    this.#parts = parts;
  }

  #init() {
    //  If the element was disconected before the DOM finished loading
    if (!this.isConnected || this.#controller) {
      return;
    }

    const parts = this.#getParts();

    //  There is a format issue or the parts will be injected later
    if (!parts.menu || !parts.button) {
      return;
    }

    try {
      this.#controller = new MenuButtonController(this, {
        ...parts,
        ...this.#getAttributeConfig(),
      } as MenuButtonControllerConfig);

      this.#parts = parts;
    } catch (error) {
      console.warn(
        "Appret menu button: couldn't set up <appret-menu-button>.",
        error,
      );
    }
  }

  #getParts(): MenuButtonParts {
    const own = (selector: string, root: Element = this) =>
      [...root.querySelectorAll<HTMLElement>(selector)].filter(
        (el) => closestElementOfType(el, MenuButtonElement) === this,
      );

    const menu = own('[data-appret-part~="menu-button.menu"]')[0];

    if (menu) {
      //    In case the parent menu custom element is defined after the menu button
      this.#waitForUndefinedAncestors(menu);
    }

    const menuElement = menu ? closestElementOfType(menu, MenuElement) : null;

    //  The menu button can be set up before its <appret-menu> child is upgraded
    if (menuElement && !(menuElement instanceof MenuElement)) {
      customElements.upgrade(menuElement);
    }

    return {
      button: own('[data-appret-part~="menu-button.button"]')[0],
      menu,
      menuController:
        menuElement instanceof MenuElement ? menuElement : undefined,
    };
  }

  #waitForUndefinedAncestors(menu: HTMLElement) {
    for (
      let el = menu.parentElement;
      el && el !== this;
      el = el.parentElement
    ) {
      //    An ancestor of the button
      const name = el.localName;
      if (
        name.includes("-") &&
        !customElements.get(name) &&
        !this.#awaitedElements.has(name)
      ) {
        //  The element is not defined yet
        this.#awaitedElements.add(name);
        customElements.whenDefined(name).then(() => {
          this.#awaitedElements.delete(name);
          //    Re-sychronize when it's defined
          this.#synchronize();
        });
      }
    }
  }

  #getAttributeConfig() {
    return {
      visibility: enumAttribute(
        this,
        "visibility",
        ["auto", "manual"],
        "Appret menu button",
      ),
    };
  }

  disconnectedCallback() {
    this.#observer.disconnect();

    this.#controller?.destroy();
    this.#controller = undefined;
  }

  //  API
  toggleMenu({ focusButtonAfterClose = false } = {}): void {
    if (this.#controller) {
      this.#controller.toggleMenu({ focusButtonAfterClose });
    }
  }

  closeMenu({ focusButtonAfterClose = false } = {}): void {
    if (this.#controller) {
      this.#controller.closeMenu({ focusButtonAfterClose });
    }
  }

  openMenu(): void {
    if (this.#controller) {
      this.#controller.openMenu();
    }
  }
}

function areSameParts(a: MenuButtonParts, b: MenuButtonParts): boolean {
  return (
    a.button === b.button &&
    a.menu === b.menu &&
    a.menuController === b.menuController
  );
}

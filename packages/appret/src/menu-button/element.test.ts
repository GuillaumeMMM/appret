import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../define/menu.js";
import "../define/menu-button.js";
import { MenuElement } from "../menu/element.js";
import { defineElement } from "../shared/element.js";
import { MenuButtonController } from "./controller.js";
import { MenuButtonElement } from "./element.js";

// Covers what the element adds on top of MenuButtonController: finding parts,
// linking its <appret-menu>, attributes, lifecycle, forwarding the API, and
// following DOM changes. Opening and closing rules are covered in controller.test.ts.

const flush = () => new Promise((resolve) => setTimeout(resolve));

function markup(attributes = "", menuTag = "appret-menu") {
  return `
    <appret-menu-button ${attributes}>
      <button data-appret-part="menu-button.button">Edit</button>
      <${menuTag} label="Edit">
        <div data-appret-part="menu.menu menu-button.menu" class="menu">
          <div data-appret-part="menu.item">Copy</div>
          <div data-appret-part="menu.item">Cut</div>
          <div data-appret-part="menu.item">Paste</div>
        </div>
      </${menuTag}>
    </appret-menu-button>`;
}

//  A menu button around a plain menu, with no <appret-menu>
function plainMarkup() {
  return `
    <appret-menu-button>
      <button data-appret-part="menu-button.button">Edit</button>
      <div data-appret-part="menu-button.menu" class="menu">
        <button class="copy">Copy</button>
      </div>
    </appret-menu-button>`;
}

function mount(html = markup()) {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  const element = template.content.firstElementChild as MenuButtonElement;
  document.body.append(element);
  return element;
}

function parts(element: Element) {
  const get = (selector: string) => element.querySelector<HTMLElement>(selector)!;
  return {
    button: get('[data-appret-part~="menu-button.button"]'),
    menu: get('[data-appret-part~="menu-button.menu"]'),
    items: [...element.querySelectorAll<HTMLElement>('[data-appret-part~="menu.item"]')],
  };
}

function press(key: string, target = document.activeElement!) {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

let warn: ReturnType<typeof vi.spyOn>;
let uncaught: string[];
const onError = (event: ErrorEvent) => {
  uncaught.push(event.message);
  event.preventDefault();
};

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  uncaught = [];
  window.addEventListener("error", onError);
});

afterEach(() => {
  window.removeEventListener("error", onError);
  warn.mockRestore();
  document.body.innerHTML = "";
});

describe("registration", () => {
  it("registers <appret-menu-button> from appret/define/menu-button", () => {
    expect(customElements.get("appret-menu-button")).toBe(MenuButtonElement);
  });

  it("doesn't throw when the same name is defined twice", () => {
    expect(() =>
      defineElement("appret-menu-button", class extends MenuButtonElement {}),
    ).not.toThrow();
    expect(customElements.get("appret-menu-button")).toBe(MenuButtonElement);
  });

  it("works under a custom tag name", () => {
    defineElement("acme-menu-button", class extends MenuButtonElement {});
    const element = mount(markup().replaceAll("appret-menu-button", "acme-menu-button"));
    expect(parts(element).button.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("is typed by tag name", () => {
    const element = document.createElement("appret-menu-button");
    expect(element).toBeInstanceOf(MenuButtonElement);
  });
});

describe("setup", () => {
  it("finds its parts and sets up the controller when connected", () => {
    const element = mount();
    const { button, menu } = parts(element);
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(menu.id);
    expect(menu.hidden).toBe(true);
  });

  it("does nothing until it's connected", () => {
    const template = document.createElement("template");
    template.innerHTML = markup().trim();
    const element = template.content.firstElementChild!;
    expect(parts(element).button.hasAttribute("aria-haspopup")).toBe(false);
  });

  it("waits for DOMContentLoaded while the document is loading", () => {
    Object.defineProperty(document, "readyState", { configurable: true, get: () => "loading" });
    try {
      const element = mount();
      const { button } = parts(element);
      expect(button.hasAttribute("aria-haspopup")).toBe(false);

      Object.defineProperty(document, "readyState", { configurable: true, get: () => "interactive" });
      document.dispatchEvent(new Event("DOMContentLoaded"));
      expect(button.getAttribute("aria-haspopup")).toBe("menu");
    } finally {
      delete (document as unknown as Record<string, unknown>).readyState;
    }
  });

  it("sets up once its children are added after it's connected", async () => {
    const element = document.createElement("appret-menu-button");
    document.body.append(element);
    element.innerHTML = markup().replace(/^\s*<appret-menu-button[^>]*>|<\/appret-menu-button>\s*$/g, "");
    await flush();

    expect(parts(element).button.getAttribute("aria-haspopup")).toBe("menu");
    expect(uncaught).toEqual([]);
  });

  it.each(["menu-button.button", "menu-button.menu"])(
    "waits without errors while the %s part is missing",
    async (part) => {
      const element = mount(markup().replace(part, "other.part"));
      expect(element.querySelector("button")!.hasAttribute("aria-haspopup")).toBe(false);
      expect(uncaught).toEqual([]);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it("works with a plain menu, with no <appret-menu>", () => {
    const element = mount(plainMarkup());
    const { button, menu } = parts(element);
    button.click();
    expect(menu.hidden).toBe(false);

    element.querySelector<HTMLElement>(".copy")!.focus();
    press("Escape");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("only manages its own parts when menu buttons are nested", () => {
    const element = mount(
      markup().replace(
        '<div data-appret-part="menu.item">Paste</div>',
        `<div data-appret-part="menu.item">Paste</div>${plainMarkup()}`,
      ),
    );
    const inner = element.querySelector("appret-menu-button")!;
    const outerButton = element.querySelector<HTMLElement>(":scope > button")!;
    const innerButton = inner.querySelector<HTMLElement>("button")!;
    expect(outerButton.getAttribute("aria-controls")).toBe(
      element.querySelector(":scope > appret-menu > .menu")!.id,
    );
    expect(innerButton.getAttribute("aria-controls")).toBe(inner.querySelector(".menu")!.id);
  });
});

describe("with <appret-menu>", () => {
  it("opens on click and focuses the first item", () => {
    const element = mount();
    const { button, menu, items } = parts(element);
    button.click();
    expect(menu.hidden).toBe(false);
    expect(document.activeElement).toBe(items[0]);
  });

  it("opens on Up Arrow and focuses the last item", () => {
    const element = mount();
    const { button, items } = parts(element);
    button.focus();
    press("ArrowUp");
    expect(document.activeElement).toBe(items[2]);
  });

  it("closes on Escape and returns focus to the button", async () => {
    const element = mount();
    const { button, menu } = parts(element);
    button.click();
    press("Escape");
    await flush();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("closes when an item is activated", async () => {
    const element = mount();
    const { button, items } = parts(element);
    button.click();
    items[1]!.click();
    await flush();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("links an <appret-menu> under another tag name", async () => {
    defineElement("acme-menu", class extends MenuElement {});
    const element = mount(markup("", "acme-menu"));
    const { button, items } = parts(element);
    button.click();
    expect(document.activeElement).toBe(items[0]);
  });

  it("links an <appret-menu> defined after the menu button", async () => {
    const element = mount(markup("", "late-menu"));
    const { button, items } = parts(element);
    defineElement("late-menu", class extends MenuElement {});
    await flush();

    button.click();
    expect(document.activeElement).toBe(items[0]);
    press("Escape");
    await flush();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("attributes", () => {
  it("leaves the menu alone with visibility=manual", () => {
    const element = mount(markup('visibility="manual"'));
    const { button, menu } = parts(element);
    expect(menu.hidden).toBe(false);
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(menu.hidden).toBe(false);
  });

  it("ignores an invalid visibility with a warning", () => {
    const element = mount(markup('visibility="sometimes"'));
    expect(parts(element).menu.hidden).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('visibility="sometimes"'));
  });

  it("applies attribute changes after setup", () => {
    const element = mount(markup('visibility="manual"'));
    const { menu } = parts(element);
    expect(menu.hidden).toBe(false);
    element.removeAttribute("visibility");
    expect(menu.hidden).toBe(true);
  });

  it("keeps the menu open when an attribute changes", () => {
    const element = mount();
    const { button, menu } = parts(element);
    button.click();
    element.setAttribute("visibility", "auto");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(menu.hidden).toBe(false);
  });
});

describe("API", () => {
  it("openMenu(), closeMenu() and toggleMenu() open and close the menu", () => {
    const element = mount();
    const { button, menu } = parts(element);
    element.openMenu();
    expect(menu.hidden).toBe(false);
    element.closeMenu();
    expect(menu.hidden).toBe(true);
    element.toggleMenu();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    element.toggleMenu();
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("closeMenu() and toggleMenu() move focus to the button only when asked", () => {
    const element = mount();
    const { button, items } = parts(element);
    element.openMenu();
    items[0]!.focus();
    element.closeMenu();
    expect(document.activeElement).toBe(items[0]);

    element.openMenu();
    element.closeMenu({ focusButtonAfterClose: true });
    expect(document.activeElement).toBe(button);

    element.openMenu();
    items[0]!.focus();
    element.toggleMenu({ focusButtonAfterClose: true });
    expect(document.activeElement).toBe(button);
  });

  it("does nothing before setup", () => {
    const element = document.createElement("appret-menu-button");
    expect(() => {
      element.openMenu();
      element.closeMenu();
      element.toggleMenu();
    }).not.toThrow();
  });

  it("fires appret-menu-button-change on the element itself", () => {
    const element = mount();
    const changes: boolean[] = [];
    element.addEventListener("appret-menu-button-change", (e) => {
      expect(e.target).toBe(element);
      changes.push(e.detail.expanded);
    });
    parts(element).button.click();
    expect(changes).toEqual([true]);
  });
});

describe("following DOM changes", () => {
  let update: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    update = vi.spyOn(MenuButtonController.prototype, "update");
  });
  afterEach(() => {
    update.mockRestore();
  });

  it("doesn't update for changes that don't affect its parts", async () => {
    const element = mount();
    const { menu, items } = parts(element);
    items[0]!.append(" all");
    const item = document.createElement("div");
    item.dataset.appretPart = "menu.item";
    menu.append(item);
    await flush();
    expect(update).not.toHaveBeenCalled();
  });

  it("follows a button that's replaced", async () => {
    const element = mount();
    const { button: old } = parts(element);
    const next = document.createElement("button");
    next.dataset.appretPart = "menu-button.button";
    old.replaceWith(next);
    await flush();

    expect(next.getAttribute("aria-haspopup")).toBe("menu");
    next.click();
    expect(next.getAttribute("aria-expanded")).toBe("true");
  });

  it("follows the menu into another <appret-menu>", async () => {
    const element = mount();
    const { button, menu, items } = parts(element);
    const other = document.createElement("appret-menu");
    other.setAttribute("label", "Other");
    element.append(other);
    other.append(menu);
    await flush();

    expect(update).toHaveBeenCalledWith(expect.objectContaining({ menuController: other }));
    button.click();
    expect(document.activeElement).toBe(items[0]);
  });

  it("drops the link when the menu leaves its <appret-menu>", async () => {
    const element = mount();
    const { button, menu } = parts(element);
    element.append(menu);
    await flush();

    expect(update).toHaveBeenCalledWith(expect.objectContaining({ menuController: undefined }));
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });

  it("recovers when the menu part is removed and added back", async () => {
    const element = mount();
    const { button, menu } = parts(element);
    const wrapper = menu.parentElement!;
    menu.remove();
    await flush();
    wrapper.append(menu);
    await flush();

    expect(button.getAttribute("aria-controls")).toBe(menu.id);
    button.click();
    expect(menu.hidden).toBe(false);
    expect(uncaught).toEqual([]);
  });
});

describe("disconnecting", () => {
  it("restores the button's attributes and leaves the menu as it is", () => {
    const element = mount();
    const { button, menu } = parts(element);
    button.click();
    element.remove();
    expect(button.hasAttribute("aria-haspopup")).toBe(false);
    expect(button.hasAttribute("aria-expanded")).toBe(false);
    expect(button.hasAttribute("aria-controls")).toBe(false);
    expect(menu.hidden).toBe(false);
  });

  it("stops reacting to clicks once removed", () => {
    const element = mount();
    const { button } = parts(element);
    element.remove();
    button.click();
    expect(button.hasAttribute("aria-expanded")).toBe(false);
  });

  it("stops following DOM changes once removed", async () => {
    const element = mount();
    element.remove();
    const button = document.createElement("button");
    button.dataset.appretPart = "menu-button.button";
    element.prepend(button);
    await flush();
    expect(button.hasAttribute("aria-haspopup")).toBe(false);
  });

  it("sets up again when it's added back", () => {
    const element = mount();
    const { button } = parts(element);
    element.remove();
    document.body.append(element);
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    button.click();
    expect(button.getAttribute("aria-expanded")).toBe("true");
  });
});

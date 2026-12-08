export function setMenuVisibility(menu: HTMLElement, visible: boolean): void {
  if (menu.hasAttribute("popover")) {
    if (visible !== menu.matches(":popover-open")) {
      visible ? menu.showPopover() : menu.hidePopover();
    }
  } else {
    menu.toggleAttribute("hidden", !visible);
  }
}

export function h(
  type: string,
  props: Record<string, any>,
  children: HTMLElement[]
): HTMLElement {
  const el = document.createElement(type);

  for (const [key, val] of Object.entries(props)) {
    if (key === "text") {
      el.textContent = String(val);
    } else if (key === "width" || key === "height") {
      el.style[key] = typeof val === "number" ? `${val}px` : val;
    } else if (key.startsWith("on") && typeof val === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), val);
    } else {
      el.style[key as any] = val;
    }
  }

  for (const child of children) {
    el.appendChild(child);
  }

  return el;
}

// Open modals, newest last. Only the top one handles Escape and Tab.
const stack = [];

export function pushModal(id) {
  stack.push(id);
  return () => {
    const i = stack.lastIndexOf(id);
    if (i >= 0) stack.splice(i, 1);
  };
}

export const isTopModal = (id) => stack.length > 0 && stack[stack.length - 1] === id;

// Where Tab (or Shift+Tab) should move focus to stay inside the modal; null = let the browser move it.
export function tabTarget(items, active, shift) {
  if (!items.length) return null;
  const i = items.indexOf(active);
  if (shift) return i <= 0 ? items[items.length - 1] : null;
  return i === -1 || i === items.length - 1 ? items[0] : null;
}

import { describe, expect, it, vi } from 'vitest';
import { handleModalKeydown, listFocusable, restoreFocus } from './modalFocus';

describe('modalFocus', () => {
  it('Escape dispara onEscape', () => {
    const onEscape = vi.fn();
    const root = { querySelectorAll: () => [], contains: () => true, focus: vi.fn() } as unknown as HTMLElement;
    const event = { key: 'Escape', shiftKey: false, preventDefault: vi.fn(), target: null };
    handleModalKeydown(event, root, onEscape);
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('Tab desde el último foco vuelve al primero', () => {
    const first = { focus: vi.fn(), hasAttribute: () => false, getAttribute: () => null, tabIndex: 0 } as unknown as HTMLElement;
    const last = { focus: vi.fn(), hasAttribute: () => false, getAttribute: () => null, tabIndex: 0 } as unknown as HTMLElement;
    const root = {
      querySelectorAll: () => [first, last],
      contains: (n: unknown) => n === first || n === last,
      focus: vi.fn(),
    } as unknown as HTMLElement;
    const event = { key: 'Tab', shiftKey: false, preventDefault: vi.fn(), target: last };
    handleModalKeydown(event, root, () => undefined);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalled();
  });

  it('Shift+Tab desde el primero va al último', () => {
    const first = { focus: vi.fn(), hasAttribute: () => false, getAttribute: () => null, tabIndex: 0 } as unknown as HTMLElement;
    const last = { focus: vi.fn(), hasAttribute: () => false, getAttribute: () => null, tabIndex: 0 } as unknown as HTMLElement;
    const root = {
      querySelectorAll: () => [first, last],
      contains: () => true,
      focus: vi.fn(),
    } as unknown as HTMLElement;
    const event = { key: 'Tab', shiftKey: true, preventDefault: vi.fn(), target: first };
    handleModalKeydown(event, root, () => undefined);
    expect(last.focus).toHaveBeenCalled();
  });

  it('listFocusable omite disabled y tabindex negativo', () => {
    const enabled = { hasAttribute: (n: string) => n === 'disabled' ? false : false, getAttribute: () => null, tabIndex: 0 };
    const disabled = { hasAttribute: (n: string) => n === 'disabled', getAttribute: () => null, tabIndex: 0 };
    const skip = { hasAttribute: () => false, getAttribute: () => null, tabIndex: -1 };
    const root = { querySelectorAll: () => [enabled, disabled, skip] } as unknown as ParentNode;
    expect(listFocusable(root)).toEqual([enabled]);
  });

  it('restoreFocus es no-op seguro con null', () => {
    expect(() => restoreFocus(null)).not.toThrow();
  });
});

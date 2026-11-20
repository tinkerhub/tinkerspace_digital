import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render } from 'preact/compat';
import { act } from 'preact/test-utils';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './select';
import { Dialog, DialogContent, DialogTrigger, DialogTitle } from './dialog';

describe('UI Primitives: Select', () => {
  it('renders native select with dynamic placeholder from SelectValue', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await act(async () => {
      render(
        <Select value="" onValueChange={() => {}}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Choose a hub" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Kochi</SelectItem>
            <SelectItem value="2">Kozhikode</SelectItem>
          </SelectContent>
        </Select>,
        container
      );
    });

    const selectEl = container.querySelector('select');
    expect(selectEl).not.toBeNull();

    const options = container.querySelectorAll('option');
    expect(options.length).toBe(3);
    expect(options[0].textContent).toBe('Choose a hub');
    expect(options[1].textContent).toBe('Kochi');
    expect(options[2].textContent).toBe('Kozhikode');

    document.body.removeChild(container);
  });
});

describe('UI Primitives: Dialog', () => {
  let showModalSpy;
  let closeSpy;

  beforeEach(() => {
    showModalSpy = vi.fn(function () {
      this.open = true;
    });
    closeSpy = vi.fn(function () {
      this.open = false;
    });
    window.HTMLDialogElement.prototype.showModal = showModalSpy;
    window.HTMLDialogElement.prototype.close = closeSpy;
  });

  afterEach(() => {
    delete window.HTMLDialogElement.prototype.showModal;
    delete window.HTMLDialogElement.prototype.close;
  });

  it('renders dialog and calls showModal when open is true, and calls close when closed', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await act(async () => {
      render(
        <Dialog open={true} onOpenChange={() => {}}>
          <DialogContent>
            <p>Dialog body</p>
          </DialogContent>
        </Dialog>,
        container
      );
    });

    const dialogEl = container.querySelector('dialog');
    expect(dialogEl).not.toBeNull();
    expect(showModalSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      render(
        <Dialog open={false} onOpenChange={() => {}}>
          <DialogContent>
            <p>Dialog body</p>
          </DialogContent>
        </Dialog>,
        container
      );
    });

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('dialog')).toBeNull();

    document.body.removeChild(container);
  });

  it('closes on backdrop click but not on clicks inside content (incl. keyboard-style 0,0 clicks)', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onOpenChange = vi.fn();

    await act(async () => {
      render(
        <Dialog open={true} onOpenChange={onOpenChange}>
          <DialogContent>
            <button id="inner">Save</button>
          </DialogContent>
        </Dialog>,
        container
      );
    });

    container.querySelector('#inner').dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: 0, clientY: 0 })
    );
    expect(onOpenChange).not.toHaveBeenCalled();

    container.querySelector('dialog').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    document.body.removeChild(container);
  });

  it('Escape (cancel) is prevented and routed through onOpenChange so `open` stays authoritative', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onOpenChange = vi.fn();

    await act(async () => {
      render(
        <Dialog open={true} onOpenChange={onOpenChange}>
          <DialogContent>body</DialogContent>
        </Dialog>,
        container
      );
    });

    const cancel = new Event('cancel', { cancelable: true });
    container.querySelector('dialog').dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    document.body.removeChild(container);
  });

  it('labels the dialog by its title and preserves an explicit aria-label', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    await act(async () => {
      render(
        <Dialog open={true} onOpenChange={() => {}}>
          <DialogContent>
            <DialogTitle>Add new space</DialogTitle>
          </DialogContent>
        </Dialog>,
        container
      );
    });

    const dialogEl = container.querySelector('dialog');
    const title = container.querySelector('h3');
    expect(title.id).toBeTruthy();
    expect(dialogEl.getAttribute('aria-labelledby')).toBe(title.id);

    await act(async () => {
      render(
        <Dialog open={true} onOpenChange={() => {}}>
          <DialogContent aria-label="Custom label">
            <DialogTitle>Add new space</DialogTitle>
          </DialogContent>
        </Dialog>,
        container
      );
    });
    const relabelled = container.querySelector('dialog');
    expect(relabelled.getAttribute('aria-label')).toBe('Custom label');
    expect(relabelled.hasAttribute('aria-labelledby')).toBe(false);

    document.body.removeChild(container);
  });
});

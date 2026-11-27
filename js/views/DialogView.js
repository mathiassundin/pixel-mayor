/* Borgmästaren – tillgängliga modala dialoger med fokusfälla (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  class DialogView {
    constructor() {
      this.layer = document.getElementById('dialog-layer');
      this.dialog = document.getElementById('dialog');
      this.titleEl = document.getElementById('dialog-title');
      this.bodyEl = document.getElementById('dialog-body');
      this.actionsEl = document.getElementById('dialog-actions');
      this.closeBtn = document.getElementById('dialog-close');
      this.stack = [];
      this.current = null;
      this.closeBtn.addEventListener('click', () => {
        if (this.current && this.current.dismissible !== false) this.close(null);
      });
      this.layer.addEventListener('mousedown', (e) => {
        if (e.target === this.layer && this.current && this.current.dismissible !== false) this.close(null);
      });
      this.dialog.addEventListener('keydown', (e) => this._onKey(e));
    }

    get isOpen() {
      return !!this.current;
    }

    _onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (this.current && this.current.dismissible !== false) this.close(null);
        return;
      }
      if (e.key === 'Tab') {
        const f = this._focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    _focusables() {
      return Array.from(this.dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => !el.disabled && !el.hidden && el.offsetParent !== null);
    }

    /**
     * cfg: { title, html|node, actions:[{label, kind, onClick, close, id}], onClose, dismissible, wide, initialFocus }
     * Returnerar ett Promise som löses med resultatet vid stängning.
     */
    open(cfg) {
      return new Promise((resolve) => {
        if (this.current) this.stack.push(this.current);
        else this._returnFocus = document.activeElement;
        this.current = Object.assign({}, cfg, { _resolve: resolve });
        this._render();
      });
    }

    _render() {
      const cfg = this.current;
      this.titleEl.textContent = cfg.title || '';
      this.bodyEl.innerHTML = '';
      if (cfg.node) this.bodyEl.appendChild(cfg.node);
      else if (cfg.html != null) this.bodyEl.innerHTML = cfg.html;
      else if (cfg.text != null) {
        const p = document.createElement('p');
        p.textContent = cfg.text;
        this.bodyEl.appendChild(p);
      }
      this.actionsEl.innerHTML = '';
      (cfg.actions || []).forEach((a) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn' + (a.kind === 'primary' ? ' btn-primary' : a.kind === 'danger' ? ' btn-danger' : '');
        b.innerHTML = a.label;
        if (a.id) b.id = a.id;
        b.addEventListener('click', () => {
          let result = a.value != null ? a.value : a.label;
          if (a.onClick) {
            const r = a.onClick(this);
            if (r === false) return;
            if (r !== undefined) result = r;
          }
          if (a.close !== false) this.close(result);
        });
        this.actionsEl.appendChild(b);
      });
      this.closeBtn.hidden = cfg.dismissible === false;
      this.dialog.classList.toggle('wide', !!cfg.wide);
      this.layer.hidden = false;
      this.dialog.scrollTop = 0;
      if (cfg.onOpen) cfg.onOpen(this.bodyEl);
      requestAnimationFrame(() => {
        let target = cfg.initialFocus ? this.dialog.querySelector(cfg.initialFocus) : null;
        if (!target) target = this.actionsEl.querySelector('.btn-primary') || this._focusables()[0];
        if (target) target.focus({ preventScroll: true });
      });
    }

    close(result) {
      const cfg = this.current;
      if (!cfg) return;
      this.current = null;
      if (this.stack.length) {
        this.current = this.stack.pop();
        this._render();
      } else {
        this.layer.hidden = true;
        this.bodyEl.innerHTML = '';
        if (this._returnFocus && document.contains(this._returnFocus)) {
          try {
            this._returnFocus.focus();
          } catch (e) {
            /* ignorera */
          }
        }
      }
      if (cfg.onClose) cfg.onClose(result);
      cfg._resolve(result);
    }

    confirm(title, text, okLabel, kind) {
      return this.open({
        title: title,
        text: text,
        actions: [
          { label: 'Avbryt', value: false },
          { label: okLabel || 'OK', kind: kind || 'primary', value: true }
        ]
      }).then((r) => r === true);
    }

    alert(title, text) {
      return this.open({ title: title, text: text, actions: [{ label: 'OK', kind: 'primary', value: true }] });
    }
  }

  BM.DialogView = DialogView;
})();

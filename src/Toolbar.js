/**
 * Toolbar.js
 *
 * The item-picker panel shown during BUILD phase.
 *
 * Layout modes
 * ─────────────────────────────────────────────────────────────────────────────
 *  DESKTOP  (viewport CSS width > 900 px):
 *    Fixed horizontal strip at the bottom of the virtual canvas.
 *    Each slot is a rounded square showing a mini item render + count badge.
 *
 *  MOBILE   (viewport CSS width ≤ 900 px):
 *    Fixed vertical strip on the RIGHT side of the virtual canvas.
 *    About 150 virtual px wide; slots stack vertically with large touch targets.
 *    Play area is left untouched — the toolbar overlays the right edge.
 *    Supports vertical scrolling when slots overflow the screen height.
 *
 * Dragging a slot begins an item drag via ItemManager.
 *
 * Item inventory is a Map: itemType → { ItemClass, count, label }
 */

import { WoodenPlank }      from './items/WoodenPlank.js';
import { BouncePad }        from './items/BouncePad.js';
import { Fan }              from './items/Fan.js';
import { Catapult }         from './items/Catapult.js';
import { ElevatorPlatform } from './items/ElevatorPlatform.js';
import { RopeHook }         from './items/RopeHook.js';

// ─── DESKTOP toolbar geometry (virtual px) ───────────────────────────────────
const TB_H        = 160;          // toolbar panel height
const TB_Y        = 1080 - TB_H;  // top y of panel
const SLOT_W      = 130;          // slot card width
const SLOT_H      = 138;          // slot card height (protrudes above panel)
const SLOT_PAD    = 14;           // gap between slots
const SLOT_RADIUS = 16;
const ICON_SCALE  = 0.90;
const ICON_AREA_H = 96;
const LABEL_H     = 28;

// ─── MOBILE (vertical) toolbar geometry (virtual px) ─────────────────────────
// The panel sits on the RIGHT edge of the 1920-wide virtual canvas.
// Wide enough that it forms a clearly separate side-panel, not an overlay.
const MV_W          = 260;          // panel width
const MV_X          = 1920 - MV_W;  // panel left edge  (= 1660)
const MV_SLOT_W     = 220;          // card width inside panel
const MV_SLOT_H     = 220;          // card height (square)
const MV_SLOT_PAD   = 16;           // vertical gap between cards
const MV_SLOT_OFF_X = (MV_W - MV_SLOT_W) / 2; // horizontal centering
const MV_SLOT_RADIUS = 20;
const MV_ICON_SCALE  = 1.10;        // larger icon to fill the bigger card
const MV_LABEL_H     = 36;          // taller label strip
// First slot starts this many virtual px from the top
const MV_SLOT_START_Y = 24;

// ─── Palette ─────────────────────────────────────────────────────────────────
const C = {
  panel:       'rgba(25,40,15,0.88)',
  panelBorder: 'rgba(255,200,80,0.30)',

  slot:        '#C4A96A',
  slotTop:     '#D9BC80',
  slotBottom:  '#9E7E42',
  slotHL:      '#DBC88A',
  slotHLTop:   '#EDD898',
  slotBorder:  '#7A5C20',
  slotBorderHL:'#9A7C40',

  slotEmpty:   '#7A6A4A',
  slotEmptyBdr:'#5A4A2A',

  badge:       '#2C1A05',
  badgeBg:     'rgba(20,10,0,0.80)',
  badgeText:   '#FFE08A',

  label:       '#FFFFFF',
  labelShadow: 'rgba(0,0,0,0.60)',
  labelEmpty:  'rgba(180,160,120,0.5)',

  emptyText:   'rgba(180,160,120,0.45)',

  // Mobile separator
  separator:   'rgba(255,200,80,0.50)',
};

// ─── Factory map ─────────────────────────────────────────────────────────────
const ITEM_CLASSES = {
  wooden_plank:      WoodenPlank,
  bounce_pad:        BouncePad,
  fan:               Fan,
  catapult:          Catapult,
  elevator_platform: ElevatorPlatform,
  rope_hook:         RopeHook,
};

export class Toolbar {
  /**
   * @param {import('./ItemManager.js').ItemManager} itemManager
   * @param {import('./InputHandler.js').InputHandler} inputHandler
   */
  constructor(itemManager, inputHandler) {
    this._im     = itemManager;
    this._input  = inputHandler;

    this._t = 0;

    /** Inventory: Map of itemType → { count: number, label: string } */
    this._inventory = new Map();

    /** Slot layout: computed by _buildSlots() */
    this._slots = [];

    /** Current viewport CSS dimensions — updated by setViewport() */
    this._cssW = 1920;
    this._cssH = 1080;

    /**
     * true  = mobile vertical layout (viewport CSS width ≤ 900)
     * false = desktop horizontal layout
     */
    this._isMobile = false;

    /**
     * Vertical scroll offset for the mobile panel (virtual px).
     * Positive values scroll the slot list upward (reveal lower slots).
     */
    this._scrollOffset = 0;

    this._hoverSlot   = -1;
    this._dragSlotIdx = -1;

    this._repositioning    = false;
    this._pendingReposition    = null;
    this._pendingRepositionPos = null;
    this._REPOSITION_THRESHOLD = 8;

    this._bindInput();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Call this whenever the window is resized so the toolbar knows which layout
   * mode to use.  `cssW` / `cssH` are the CSS pixel dimensions of the window.
   * @param {number} cssW
   * @param {number} cssH
   */
  setViewport(cssW, cssH) {
    const wasMobile  = this._isMobile;
    this._cssW       = cssW;
    this._cssH       = cssH;
    this._isMobile   = cssW <= 900;

    if (wasMobile !== this._isMobile) {
      // Layout mode switched — reset scroll and rebuild
      this._scrollOffset = 0;
      this._buildSlots();
    }
  }

  loadInventory(inventory) {
    this._inventory.clear();
    for (const entry of inventory) {
      const ItemClass = ITEM_CLASSES[entry.type];
      if (!ItemClass) {
        console.warn(`[Toolbar] Unknown item type: ${entry.type}`);
        continue;
      }
      this._inventory.set(entry.type, {
        ItemClass,
        count: entry.count,
        label: new ItemClass().label,
      });
    }
    this._scrollOffset = 0;
    this._buildSlots();
  }

  returnItem(item) {
    const entry = this._inventory.get(item.type);
    if (entry) {
      entry.count += 1;
    } else {
      const ItemClass = ITEM_CLASSES[item.type];
      if (ItemClass) {
        this._inventory.set(item.type, { ItemClass, count: 1, label: item.label });
      }
    }
    this._buildSlots();
  }

  consumeItem(type) {
    const entry = this._inventory.get(type);
    if (!entry) return;
    entry.count = Math.max(0, entry.count - 1);
    this._buildSlots();
  }

  reset() {
    this._inventory.forEach((entry) => { entry.count = 0; });
    this._buildSlots();
  }

  reloadFromLevel(inventory) {
    this.loadInventory(inventory);
  }

  // ─── Hit-testing ─────────────────────────────────────────────────────────

  /**
   * Returns the slot at virtual coords (wx, wy), or null.
   * Accounts for scroll offset in mobile mode.
   */
  slotAt(wx, wy) {
    if (this._isMobile) {
      for (let i = 0; i < this._slots.length; i++) {
        const s = this._slots[i];
        // Scroll-adjusted y
        const sy = s.y - this._scrollOffset;
        if (
          wx >= s.x && wx <= s.x + MV_SLOT_W &&
          sy >= MV_SLOT_START_Y - 10 &&               // panel top clip
          wy >= sy && wy <= sy + MV_SLOT_H
        ) {
          return { idx: i, type: s.type, entry: this._inventory.get(s.type) };
        }
      }
      return null;
    }

    // Desktop
    for (let i = 0; i < this._slots.length; i++) {
      const s = this._slots[i];
      if (wx >= s.x && wx <= s.x + SLOT_W && wy >= s.y && wy <= s.y + SLOT_H) {
        return { idx: i, type: s.type, entry: this._inventory.get(s.type) };
      }
    }
    return null;
  }

  /**
   * True if the virtual coord is inside the toolbar panel area.
   */
  hitTest(wx, wy) {
    if (this._isMobile) {
      return wx >= MV_X;
    }
    // Desktop: panel strip + protruding card tops
    if (wy >= TB_Y) return true;
    const slotTopY = 1080 - SLOT_H - 10;
    return wy >= slotTopY;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────

  draw(ctx, dt = 0) {
    this._t += dt;

    if (this._isMobile) {
      this._drawMobile(ctx);
    } else {
      this._drawDesktop(ctx);
    }
  }

  // ── Desktop (horizontal bottom bar) ─────────────────────────────────────

  _drawDesktop(ctx) {
    ctx.save();
    ctx.fillStyle = C.panel;
    ctx.strokeStyle = C.panelBorder;
    ctx.lineWidth = 2;
    ctx.fillRect(0, TB_Y, 1920, TB_H);
    ctx.beginPath();
    ctx.moveTo(0, TB_Y);
    ctx.lineTo(1920, TB_Y);
    ctx.strokeStyle = C.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < this._slots.length; i++) {
      this._drawSlot(ctx, i);
    }
  }

  // ── Mobile (vertical right bar) ──────────────────────────────────────────

  _drawMobile(ctx) {
    ctx.save();

    // Panel background
    ctx.fillStyle = C.panel;
    ctx.fillRect(MV_X, 0, MV_W, 1080);

    // Left separator line
    ctx.strokeStyle = C.separator;
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.moveTo(MV_X, 0);
    ctx.lineTo(MV_X, 1080);
    ctx.stroke();

    // Clip panel contents to the panel area so scrolled-out slots don't bleed
    ctx.beginPath();
    ctx.rect(MV_X, 0, MV_W, 1080);
    ctx.clip();

    ctx.restore();

    // Draw slots (with vertical scroll applied)
    for (let i = 0; i < this._slots.length; i++) {
      this._drawMobileSlot(ctx, i);
    }

    // Draw scroll indicators if content overflows
    this._drawMobileScrollIndicators(ctx);
  }

  _drawMobileScrollIndicators(ctx) {
    const totalH  = this._slots.length * (MV_SLOT_H + MV_SLOT_PAD) - MV_SLOT_PAD;
    const visible = 1080 - MV_SLOT_START_Y;
    if (totalH <= visible) return;   // no overflow — no indicators needed

    ctx.save();
    ctx.fillStyle = 'rgba(255,200,80,0.55)';
    ctx.font      = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Up arrow if scrolled down
    if (this._scrollOffset > 0) {
      ctx.fillText('▲', MV_X + MV_W / 2, 18);
    }
    // Down arrow if more content below
    if (this._scrollOffset < totalH - visible) {
      ctx.fillText('▼', MV_X + MV_W / 2, 1062);
    }
    ctx.restore();
  }

  _drawMobileSlot(ctx, idx) {
    const s     = this._slots[idx];
    const entry = this._inventory.get(s.type);
    const empty = !entry || entry.count <= 0;
    const hover = idx === this._hoverSlot;

    // Scroll-adjusted y
    const sy = s.y - this._scrollOffset;

    // Skip if outside panel bounds
    if (sy + MV_SLOT_H < 0 || sy > 1080) return;

    ctx.save();

    // Clip to panel area so slot doesn't overflow left/right
    ctx.beginPath();
    ctx.rect(MV_X, 0, MV_W, 1080);
    ctx.clip();

    // ── Card background ─────────────────────────────────────────────────────
    if (empty) {
      ctx.fillStyle  = C.slotEmpty;
      ctx.strokeStyle = C.slotEmptyBdr;
    } else {
      ctx.fillStyle  = hover ? C.slotHL : C.slot;
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
    }
    ctx.lineWidth = 2.5;
    _rrect(ctx, s.x, sy, MV_SLOT_W, MV_SLOT_H, MV_SLOT_RADIUS);
    ctx.fill();
    ctx.stroke();

    // Top highlight + bottom shadow strip
    if (!empty) {
      ctx.save();
      _rrect(ctx, s.x, sy, MV_SLOT_W, MV_SLOT_H, MV_SLOT_RADIUS);
      ctx.clip();
      ctx.fillStyle = hover ? C.slotHLTop : C.slotTop;
      ctx.fillRect(s.x, sy, MV_SLOT_W, MV_SLOT_H * 0.38);
      ctx.fillStyle = C.slotBottom;
      ctx.fillRect(s.x, sy + MV_SLOT_H * 0.72, MV_SLOT_W, MV_SLOT_H * 0.28);
      ctx.restore();
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
      ctx.lineWidth   = 2.5;
      _rrect(ctx, s.x, sy, MV_SLOT_W, MV_SLOT_H, MV_SLOT_RADIUS);
      ctx.stroke();
    }

    if (empty) {
      ctx.fillStyle    = C.emptyText;
      ctx.font         = 'bold 22px system-ui';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', s.x + MV_SLOT_W / 2, sy + MV_SLOT_H / 2 - 6);
      ctx.restore();
      return;
    }

    // ── Item icon ────────────────────────────────────────────────────────────
    const iconCX = s.x + MV_SLOT_W / 2;
    const iconCY = sy + (MV_SLOT_H - MV_LABEL_H) / 2;

    const bouncePhase = this._t * 1.6 + idx * 0.8;
    const bounceY     = Math.sin(bouncePhase) * 2.0;
    const bounceScale = 1 + Math.sin(bouncePhase * 2) * 0.018;

    ctx.save();
    _rrect(ctx, s.x + 4, sy + 4, MV_SLOT_W - 8, MV_SLOT_H - MV_LABEL_H - 2, MV_SLOT_RADIUS - 2);
    ctx.clip();

    ctx.translate(iconCX, iconCY + bounceY);
    ctx.scale(MV_ICON_SCALE * bounceScale, MV_ICON_SCALE * bounceScale);
    const preview = new entry.ItemClass(0, 0);
    preview.draw(ctx);
    ctx.restore();

    // ── Label ────────────────────────────────────────────────────────────────
    const labelY = sy + MV_SLOT_H - MV_LABEL_H / 2 + 1;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    _rrect(ctx, s.x + 1, sy + MV_SLOT_H - MV_LABEL_H, MV_SLOT_W - 2, MV_LABEL_H, 0);
    ctx.fill();

    ctx.fillStyle    = C.labelShadow;
    ctx.font         = 'bold 16px system-ui, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(entry.label, iconCX + 1, labelY + 1);
    ctx.fillStyle    = C.label;
    ctx.fillText(entry.label, iconCX, labelY);

    // ── Count badge (top-right corner) ───────────────────────────────────────
    const bx = s.x + MV_SLOT_W - 20;
    const by = sy + 20;
    const br = 18;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle   = C.badgeBg;
    ctx.fill();
    ctx.strokeStyle = C.slotBorder;
    ctx.lineWidth   = 1.5;
    ctx.stroke();

    ctx.fillStyle    = C.badgeText;
    ctx.font         = 'bold 17px system-ui, sans-serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${entry.count}`, bx, by + 1);

    ctx.restore();
  }

  _drawSlot(ctx, idx) {
    const s     = this._slots[idx];
    const entry = this._inventory.get(s.type);
    const empty = !entry || entry.count <= 0;
    const hover = idx === this._hoverSlot;

    ctx.save();

    if (empty) {
      ctx.fillStyle  = C.slotEmpty;
      ctx.strokeStyle = C.slotEmptyBdr;
    } else {
      ctx.fillStyle  = hover ? C.slotHL : C.slot;
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
    }
    ctx.lineWidth = 2.5;
    _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
    ctx.fill();
    ctx.stroke();

    if (!empty) {
      ctx.save();
      ctx.clip();
      _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
      ctx.fillStyle = hover ? C.slotHLTop : C.slotTop;
      ctx.fillRect(s.x, s.y, SLOT_W, SLOT_H * 0.38);
      ctx.fillStyle = C.slotBottom;
      ctx.fillRect(s.x, s.y + SLOT_H * 0.72, SLOT_W, SLOT_H * 0.28);
      ctx.restore();
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
      ctx.lineWidth   = 2.5;
      _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
      ctx.stroke();
    }

    if (empty) {
      ctx.fillStyle    = C.emptyText;
      ctx.font         = 'bold 22px system-ui';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', s.x + SLOT_W / 2, s.y + SLOT_H / 2 - 6);
      ctx.restore();
      return;
    }

    const iconCX = s.x + SLOT_W / 2;
    const iconCY = s.y + (SLOT_H - LABEL_H) / 2;

    const bouncePhase = this._t * 1.6 + idx * 0.8;
    const bounceY     = Math.sin(bouncePhase) * 2.0;
    const bounceScale = 1 + Math.sin(bouncePhase * 2) * 0.018;

    ctx.save();
    _rrect(ctx, s.x + 4, s.y + 4, SLOT_W - 8, SLOT_H - LABEL_H - 2, SLOT_RADIUS - 2);
    ctx.clip();

    ctx.translate(iconCX, iconCY + bounceY);
    ctx.scale(ICON_SCALE * bounceScale, ICON_SCALE * bounceScale);
    const preview = new entry.ItemClass(0, 0);
    preview.draw(ctx);
    ctx.restore();

    const labelY = s.y + SLOT_H - LABEL_H / 2 + 1;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    _rrect(ctx, s.x + 1, s.y + SLOT_H - LABEL_H - 1, SLOT_W - 2, LABEL_H + 1, SLOT_RADIUS);
    ctx.save();
    _rrect(ctx, s.x + 1, s.y + SLOT_H - LABEL_H, SLOT_W - 2, LABEL_H, 0);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle    = C.labelShadow;
    ctx.font         = `bold 13px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(entry.label, iconCX + 1, labelY + 1);
    ctx.fillStyle    = C.label;
    ctx.fillText(entry.label, iconCX, labelY);

    const bx = s.x + SLOT_W - 16;
    const by = s.y + 16;
    const br = 14;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle   = C.badgeBg;
    ctx.fill();
    ctx.strokeStyle = C.slotBorder;
    ctx.lineWidth   = 1.5;
    ctx.stroke();

    ctx.fillStyle    = C.badgeText;
    ctx.font         = `bold 13px system-ui, sans-serif`;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${entry.count}`, bx, by + 1);

    ctx.restore();
  }

  // ─── Layout ──────────────────────────────────────────────────────────────

  _buildSlots() {
    this._slots = [];
    const types = [...this._inventory.keys()];

    if (this._isMobile) {
      // Vertical layout: slots stacked top-to-bottom on the right panel
      let curY = MV_SLOT_START_Y;
      for (const type of types) {
        this._slots.push({
          x: MV_X + MV_SLOT_OFF_X,
          y: curY,
          type,
        });
        curY += MV_SLOT_H + MV_SLOT_PAD;
      }
    } else {
      // Horizontal layout: slots centred at the bottom
      const totalW = types.length * SLOT_W + (types.length - 1) * SLOT_PAD;
      let startX   = (1920 - totalW) / 2;
      const slotY  = 1080 - SLOT_H - 10;

      for (const type of types) {
        this._slots.push({ x: startX, y: slotY, type });
        startX += SLOT_W + SLOT_PAD;
      }
    }
  }

  // ─── Input binding ────────────────────────────────────────────────────────

  _bindInput() {
    this._onDragStart = ({ x, y, isTouch }) => {
      if (!this.hitTest(x, y)) {
        if (this._im.tryHandleAt(x, y) !== null) return;

        const placedItem = this._im.trySelect(x, y);
        if (placedItem) {
          this._pendingReposition    = placedItem;
          this._pendingRepositionPos = { x, y };
          this._repositioning        = false;
          this._dragSlotIdx          = -1;
          return;
        }
      }

      const hit = this.slotAt(x, y);
      if (!hit || !hit.entry || hit.entry.count <= 0) return;

      this._pendingReposition = null;
      this._repositioning     = false;

      hit.entry.count -= 1;
      this._buildSlots();
      this._dragSlotIdx = hit.idx;

      const item = new hit.entry.ItemClass(x, y);
      this._im.startDrag(item, x, y, isTouch);
    };

    this._onDragMove = ({ x, y, isTouch }) => {
      if (this._pendingReposition && !this._im.dragging) {
        const ox = this._pendingRepositionPos.x;
        const oy = this._pendingRepositionPos.y;
        if (Math.hypot(x - ox, y - oy) >= this._REPOSITION_THRESHOLD) {
          this._repositioning = true;
          this._im.startDrag(this._pendingReposition, x, y, isTouch);
          this._pendingReposition = null;
        } else {
          return;
        }
      }

      if (this._im.dragging) {
        this._im.moveDrag(x, y);
      }
      const hit = this.slotAt(x, y);
      this._hoverSlot = hit ? hit.idx : -1;
    };

    this._onDragEnd = ({ x, y }) => {
      if (this._pendingReposition) {
        this._pendingReposition = null;
        return;
      }

      if (!this._im.dragging) return;
      const draggedItem = this._im.dragging;
      const result = this._im.endDrag(x, y);

      if (!result.placed) {
        this.returnItem(draggedItem);
      }
      this._repositioning = false;
      this._dragSlotIdx   = -1;
    };

    // ── Mobile scroll: treat a quick drag within the panel as a scroll ───────
    this._onScroll = ({ x, y, dy }) => {
      if (!this._isMobile) return;
      if (x < MV_X) return;  // not inside panel

      const totalH  = this._slots.length * (MV_SLOT_H + MV_SLOT_PAD) - MV_SLOT_PAD;
      const visible = 1080 - MV_SLOT_START_Y;
      if (totalH <= visible) return;  // no overflow

      this._scrollOffset = Math.max(0, Math.min(totalH - visible, this._scrollOffset - dy));
    };

    this._input.on('dragStart', this._onDragStart);
    this._input.on('dragMove',  this._onDragMove);
    this._input.on('dragEnd',   this._onDragEnd);
    this._input.on('dragMove',  this._onScroll);
  }

  destroy() {
    this._input.off('dragStart', this._onDragStart);
    this._input.off('dragMove',  this._onDragMove);
    this._input.off('dragEnd',   this._onDragEnd);
    this._input.off('dragMove',  this._onScroll);
  }
}

// ── Utility ──────────────────────────────────────────────────────────────────
function _rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

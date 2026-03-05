/**
 * Toolbar.js
 *
 * The item-picker panel shown during BUILD phase.
 *
 * Layout (landscape, virtual 1920×1080)
 * ─────────────────────────────────────
 *   Fixed strip at the bottom of the screen.
 *   Each slot is a rounded square showing a mini item render + count badge.
 *   Dragging a slot begins an item drag via ItemManager.
 *
 * Portrait layout: panel on the left side (auto-detected by aspect ratio).
 * We detect portrait when canvas height > canvas width in virtual coords
 * — but since the virtual resolution is always 1920×1080, we just keep
 * the bottom toolbar for now and the wider slot supports touch targets.
 *
 * Item inventory is a Map: itemType → { ItemClass, count, label }
 */

import { WoodenPlank }      from './items/WoodenPlank.js';
import { BouncePad }        from './items/BouncePad.js';
import { Fan }              from './items/Fan.js';
import { Catapult }         from './items/Catapult.js';
import { ElevatorPlatform } from './items/ElevatorPlatform.js';
import { RopeHook }         from './items/RopeHook.js';

// ─── Toolbar geometry (virtual px) ───────────────────────────────────────────
const TB_H        = 160;   // toolbar panel height — taller for bigger cards
const TB_Y        = 1080 - TB_H; // top y
const SLOT_W      = 130;   // wider card slots
const SLOT_H      = 138;   // taller — cards protrude above the panel edge
const SLOT_PAD    = 14;    // gap between slots
const SLOT_RADIUS = 16;
const ICON_SCALE  = 0.90;  // items draw large, nearly filling the slot
const ICON_AREA_H = 96;    // vertical space reserved for the item icon
const LABEL_H     = 28;    // height reserved for label text at bottom

// ─── Palette ─────────────────────────────────────────────────────────────────
const C = {
  // Panel background — dark translucent strip
  panel:       'rgba(25,40,15,0.88)',
  panelBorder: 'rgba(255,200,80,0.30)',

  // Card (slot) colours — warm tan inspired by reference image
  slot:        '#C4A96A',   // warm tan/beige
  slotTop:     '#D9BC80',   // lighter top highlight
  slotBottom:  '#9E7E42',   // darker bottom shadow
  slotHL:      '#DBC88A',   // hover: slightly lighter
  slotHLTop:   '#EDD898',
  slotBorder:  '#7A5C20',   // dark brown border
  slotBorderHL:'#9A7C40',   // hover border

  // Empty slot
  slotEmpty:   '#7A6A4A',
  slotEmptyBdr:'#5A4A2A',

  // Count badge
  badge:       '#2C1A05',
  badgeBg:     'rgba(20,10,0,0.80)',
  badgeText:   '#FFE08A',

  // Label
  label:       '#FFFFFF',
  labelShadow: 'rgba(0,0,0,0.60)',
  labelEmpty:  'rgba(180,160,120,0.5)',

  // Empty dash
  emptyText:   'rgba(180,160,120,0.45)',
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

    /** Elapsed time for idle animations */
    this._t = 0;

    /**
     * Inventory: Map of itemType → { count: number, label: string }
     */
    this._inventory = new Map();

    /** Slot layout: computed by _buildSlots() */
    this._slots = [];

    /** Index of the slot currently being hovered (for visual feedback) */
    this._hoverSlot = -1;

    /** Currently highlighted slot (drag source) */
    this._dragSlotIdx = -1;

    /**
     * True when the active drag is repositioning an already-placed item
     * (as opposed to dragging a fresh item from a toolbar slot).
     */
    this._repositioning = false;

    /**
     * A placed item that the player pressed down on and might drag to
     * reposition.  We don't start the actual drag until they move enough
     * to distinguish a drag from a tap-to-select.
     */
    this._pendingReposition     = null;
    this._pendingRepositionPos  = null;
    /** Minimum movement (virtual px) to commit a reposition drag */
    this._REPOSITION_THRESHOLD  = 8;

    this._bindInput();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Load item inventory from a level definition.
   * inventory is an array of { type: string, count: number }
   */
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
    this._buildSlots();
  }

  /**
   * Return an item to the toolbar inventory (called when placement is cancelled
   * or item is removed from the level).
   * @param {import('./Item.js').Item} item
   */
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

  /**
   * Consume one item from inventory (called when dragged item is placed).
   * Does NOT create the item — ItemManager owns the instance.
   */
  consumeItem(type) {
    const entry = this._inventory.get(type);
    if (!entry) return;
    entry.count = Math.max(0, entry.count - 1);
    this._buildSlots();
  }

  /** Return all remaining items to inventory and clear. */
  reset() {
    this._inventory.forEach((entry) => { entry.count = 0; });
    this._buildSlots();
  }

  /**
   * Re-load the original counts from a level definition (for retry).
   */
  reloadFromLevel(inventory) {
    this.loadInventory(inventory);
  }

  // ─── Hit-testing ─────────────────────────────────────────────────────────

  /**
   * Returns the slot at virtual coords (wx, wy), or null.
   * @returns {{ idx: number, type: string, entry: object } | null}
   */
  slotAt(wx, wy) {
    for (let i = 0; i < this._slots.length; i++) {
      const s = this._slots[i];
      if (wx >= s.x && wx <= s.x + SLOT_W && wy >= s.y && wy <= s.y + SLOT_H) {
        return { idx: i, type: s.type, entry: this._inventory.get(s.type) };
      }
    }
    return null;
  }

  /**
   * True if virtual coord (wx, wy) is inside the toolbar panel or any slot card.
   * Slots protrude above TB_Y, so we test against the topmost slot y too.
   */
  hitTest(wx, wy) {
    // Panel area
    if (wy >= TB_Y) return true;
    // Card protrusion area
    const slotTopY = 1080 - SLOT_H - 10;
    return wy >= slotTopY;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────

  /**
   * Draw the toolbar.  Should be called last (on top of everything).
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [dt] — delta time for animations
   */
  draw(ctx, dt = 0) {
    this._t += dt;

    // Panel background — the bottom strip
    ctx.save();
    ctx.fillStyle = C.panel;
    ctx.strokeStyle = C.panelBorder;
    ctx.lineWidth = 2;
    // Panel is a flat rectangle, slots protrude slightly above it
    ctx.fillRect(0, TB_Y, 1920, TB_H);
    // Subtle top border line
    ctx.beginPath();
    ctx.moveTo(0, TB_Y);
    ctx.lineTo(1920, TB_Y);
    ctx.strokeStyle = C.panelBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Slots (drawn on top of panel — they extend above the panel top edge)
    for (let i = 0; i < this._slots.length; i++) {
      this._drawSlot(ctx, i);
    }
  }

  _drawSlot(ctx, idx) {
    const s     = this._slots[idx];
    const entry = this._inventory.get(s.type);
    const empty = !entry || entry.count <= 0;
    const hover = idx === this._hoverSlot;

    ctx.save();

    // ── Card background ───────────────────────────────────────────────────────
    // Three-layer card: dark bottom shadow, main fill, light top highlight
    if (empty) {
      // Dimmed empty card
      ctx.fillStyle = C.slotEmpty;
      ctx.strokeStyle = C.slotEmptyBdr;
    } else {
      ctx.fillStyle = hover ? C.slotHL : C.slot;
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
    }
    ctx.lineWidth = 2.5;
    _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
    ctx.fill();
    ctx.stroke();

    // Top highlight strip (gives a nice raised/3D card feel)
    if (!empty) {
      ctx.save();
      ctx.clip();  // clip to card shape
      _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
      ctx.fillStyle = hover ? C.slotHLTop : C.slotTop;
      ctx.fillRect(s.x, s.y, SLOT_W, SLOT_H * 0.38);
      // Bottom shadow strip
      ctx.fillStyle = C.slotBottom;
      ctx.fillRect(s.x, s.y + SLOT_H * 0.72, SLOT_W, SLOT_H * 0.28);
      ctx.restore();
      // Re-stroke border on top of fill
      ctx.strokeStyle = hover ? C.slotBorderHL : C.slotBorder;
      ctx.lineWidth = 2.5;
      _rrect(ctx, s.x, s.y, SLOT_W, SLOT_H, SLOT_RADIUS);
      ctx.stroke();
    }

    if (empty) {
      // Empty slot — show a muted dash
      ctx.fillStyle = C.emptyText;
      ctx.font = 'bold 22px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', s.x + SLOT_W / 2, s.y + SLOT_H / 2 - 6);
      ctx.restore();
      return;
    }

    // ── Item icon — fills the upper portion of the card ───────────────────────
    const iconCX = s.x + SLOT_W / 2;
    // Centre the icon in the icon area (leave LABEL_H at bottom for text)
    const iconCY = s.y + (SLOT_H - LABEL_H) / 2;

    // Gentle idle bounce animation
    const bouncePhase = this._t * 1.6 + idx * 0.8;
    const bounceY     = Math.sin(bouncePhase) * 2.0;
    const bounceScale = 1 + Math.sin(bouncePhase * 2) * 0.018;

    // Clip drawing to card so item doesn't overflow edges
    ctx.save();
    _rrect(ctx, s.x + 4, s.y + 4, SLOT_W - 8, SLOT_H - LABEL_H - 2, SLOT_RADIUS - 2);
    ctx.clip();

    ctx.translate(iconCX, iconCY + bounceY);
    ctx.scale(ICON_SCALE * bounceScale, ICON_SCALE * bounceScale);
    const preview = new entry.ItemClass(0, 0);
    preview.draw(ctx);
    ctx.restore();

    // ── Label ─────────────────────────────────────────────────────────────────
    const labelY = s.y + SLOT_H - LABEL_H / 2 + 1;
    // Label background strip (slightly darker than card)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    _rrect(ctx, s.x + 1, s.y + SLOT_H - LABEL_H - 1, SLOT_W - 2, LABEL_H + 1, SLOT_RADIUS);
    ctx.save();
    // Only fill the bottom half of the path (clip trick: fill then cut top)
    _rrect(ctx, s.x + 1, s.y + SLOT_H - LABEL_H, SLOT_W - 2, LABEL_H, 0);
    ctx.fill();
    ctx.restore();

    // Label text
    ctx.fillStyle = C.labelShadow;
    ctx.font = `bold 13px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(entry.label, iconCX + 1, labelY + 1);
    ctx.fillStyle = C.label;
    ctx.fillText(entry.label, iconCX, labelY);

    // ── Count badge (top-right corner) ────────────────────────────────────────
    const bx = s.x + SLOT_W - 16;
    const by = s.y + 16;
    const br = 14;

    // Badge background pill
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = C.badgeBg;
    ctx.fill();
    ctx.strokeStyle = C.slotBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Badge text  ×N
    ctx.fillStyle = C.badgeText;
    ctx.font = `bold 13px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${entry.count}`, bx, by + 1);

    ctx.restore();
  }

  // ─── Layout ──────────────────────────────────────────────────────────────

  _buildSlots() {
    this._slots = [];
    const types = [...this._inventory.keys()];
    const totalW = types.length * SLOT_W + (types.length - 1) * SLOT_PAD;
    let startX = (1920 - totalW) / 2;
    // Cards sit with their bottom 10px above the screen bottom,
    // protruding 10px above the panel top edge for a nice "card tray" look
    const slotY = 1080 - SLOT_H - 10;

    for (const type of types) {
      this._slots.push({ x: startX, y: slotY, type });
      startX += SLOT_W + SLOT_PAD;
    }
  }

  // ─── Input binding ────────────────────────────────────────────────────────

  _bindInput() {
    this._onDragStart = ({ x, y }) => {
      // ── Priority 1: pointer on a placed item body → may reposition ───────
      // We don't start the drag immediately — we wait until the pointer moves
      // beyond REPOSITION_THRESHOLD to distinguish a tap-to-select from a
      // drag-to-move.  The actual startDrag() is deferred to _onDragMove.
      //
      // IMPORTANT: Do NOT call trySelect (which deselects the current item)
      // when the pointer is on a selection handle — the tap handler in main.js
      // needs the item to remain selected so it can fire rotate/remove.
      if (!this.hitTest(x, y)) {
        // If pointer lands on a handle of the currently-selected item, let
        // the tap event handle it — don't touch selection state here.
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

      // ── Priority 2: drag a new item from the toolbar ──────────────────────
      const hit = this.slotAt(x, y);
      if (!hit || !hit.entry || hit.entry.count <= 0) return;

      this._pendingReposition = null;
      this._repositioning     = false;

      // Consume from inventory
      hit.entry.count -= 1;
      this._buildSlots();
      this._dragSlotIdx = hit.idx;

      // Create item and hand to ItemManager
      const item = new hit.entry.ItemClass(x, y);
      this._im.startDrag(item, x, y);
    };

    this._onDragMove = ({ x, y }) => {
      // Commit a pending reposition once the pointer moves far enough
      if (this._pendingReposition && !this._im.dragging) {
        const ox = this._pendingRepositionPos.x;
        const oy = this._pendingRepositionPos.y;
        if (Math.hypot(x - ox, y - oy) >= this._REPOSITION_THRESHOLD) {
          // Commit: pick up the placed item for repositioning.
          // startDrag already sets position, so fall through to moveDrag below.
          this._repositioning = true;
          this._im.startDrag(this._pendingReposition, x, y);
          this._pendingReposition = null;
          // Fall through to moveDrag so position updates this frame too.
        } else {
          return; // still below threshold — wait
        }
      }

      if (this._im.dragging) {
        this._im.moveDrag(x, y);
      }
      // Hover highlight
      const hit = this.slotAt(x, y);
      this._hoverSlot = hit ? hit.idx : -1;
    };

    this._onDragEnd = ({ x, y }) => {
      // If the pointer went up before threshold was reached, it was a tap —
      // just clear pending state (selection already applied in dragStart).
      if (this._pendingReposition) {
        this._pendingReposition = null;
        return;
      }

      if (!this._im.dragging) return;
      const draggedItem = this._im.dragging;
      const result = this._im.endDrag(x, y);

      if (!result.placed) {
        // Whether repositioning or dragging from toolbar, return to inventory
        this.returnItem(draggedItem);
      }
      this._repositioning = false;
      this._dragSlotIdx   = -1;
    };

    this._input.on('dragStart', this._onDragStart);
    this._input.on('dragMove',  this._onDragMove);
    this._input.on('dragEnd',   this._onDragEnd);
  }

  destroy() {
    this._input.off('dragStart', this._onDragStart);
    this._input.off('dragMove',  this._onDragMove);
    this._input.off('dragEnd',   this._onDragEnd);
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

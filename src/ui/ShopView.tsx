// Shop-Phase: Shop, Grid, Lager, Verkaufen. Drag & Drop mit dnd-kit; Klick auf ein Angebot kauft auf den ersten freien Platz.
import { DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { useState, type ReactNode } from 'react';
import { PERKS, RUN_RULES } from '../data/economy';
import { COMBAT_RULES } from '../data/rules';
import { levelName } from '../engine/simulate';
import type { Level } from '../engine/types';
import { GRID_SIZE, isSlotOpen, priceOf, sellPriceOf, slotCoords } from '../game/rules';
import { buy, move, reroll, sell, toggleFreeze, type RunState, type Slot } from '../game/run';
import { ItemInfo, ItemTile } from './ItemTile';

type Hover = { defId: string; level: Level } | null;

interface Props {
  state: RunState;
  /** Führt eine Aktion aus; Fehler werden oben als Meldung angezeigt */
  act: (action: (s: RunState) => RunState) => void;
  onFight: () => void;
}

function parseId(id: string): { kind: 'shop' | 'grid' | 'storage' | 'sell'; index: number } {
  const [kind, index] = id.split(':');
  return { kind: kind as 'shop' | 'grid' | 'storage' | 'sell', index: Number(index ?? 0) };
}

function Draggable({ id, children, onHover, item }: { id: string; children: ReactNode; onHover: (h: NonNullable<Hover>) => void; item: { defId: string; level: Level } }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`draggable${isDragging ? ' dragging' : ''}`}
      onMouseEnter={() => onHover(item)}
      onFocus={() => onHover(item)}
    >
      {children}
    </div>
  );
}

function DropSlot({ id, locked, children, label }: { id: string; locked?: boolean; children?: ReactNode; label?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: locked });
  return (
    <div ref={setNodeRef} className={`slot${locked ? ' locked' : ''}${isOver ? ' over' : ''}`} aria-label={label}>
      {locked ? <span className="lock">gesperrt</span> : children}
    </div>
  );
}

export function ShopView({ state, act, onFight }: Props) {
  const [hover, setHover] = useState<Hover>(null);
  const [dragging, setDragging] = useState<{ defId: string; level: Level } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const itemAt = (id: string) => {
    const { kind, index } = parseId(id);
    if (kind === 'shop') return state.shop[index];
    if (kind === 'grid') return state.grid[index];
    if (kind === 'storage') return state.storage[index];
    return null;
  };

  const onDragStart = (e: DragStartEvent) => {
    const item = itemAt(String(e.active.id));
    setDragging(item ? { defId: item.defId, level: item.level } : null);
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    if (!e.over) return;
    const from = parseId(String(e.active.id));
    const to = parseId(String(e.over.id));
    const toSlot: Slot | null = to.kind === 'grid' || to.kind === 'storage' ? { area: to.kind, index: to.index } : null;
    if (from.kind === 'shop') {
      if (toSlot) act((s) => buy(s, from.index, toSlot));
      return;
    }
    const fromSlot: Slot = { area: from.kind as 'grid' | 'storage', index: from.index };
    if (to.kind === 'sell') act((s) => sell(s, fromSlot));
    else if (toSlot) act((s) => move(s, fromSlot, toSlot));
  };

  // Grid: Reihe für Reihe von oben nach unten
  const gridCells = Array.from({ length: GRID_SIZE }, (_, index) => {
    const item = state.grid[index];
    const [x, y] = slotCoords(index);
    return (
      <DropSlot key={index} id={`grid:${index}`} locked={!isSlotOpen(index, state.round)} label={`Grid Spalte ${x + 1}, Reihe ${y + 1}`}>
        {item && (
          <Draggable id={`grid:${index}`} onHover={setHover} item={item}>
            <ItemTile defId={item.defId} level={item.level} />
          </Draggable>
        )}
      </DropSlot>
    );
  });

  const gridEmpty = state.grid.every((i) => !i);

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <section className="panel">
        <div className="row-head">
          <h2>Shop</h2>
          <button className="secondary" onClick={() => act(reroll)} disabled={state.gold < RUN_RULES.rerollCost}>
            Neu würfeln ({RUN_RULES.rerollCost} Gold)
          </button>
        </div>
        <div className="shop">
          {state.shop.map((offer, i) =>
            offer ? (
              <div key={i} className={`offer${offer.frozen ? ' frozen' : ''}${state.gold < priceOf(offer.level) ? ' expensive' : ''}`}>
                <Draggable id={`shop:${i}`} onHover={setHover} item={offer}>
                  <div className="fill" onClick={() => act((s) => buy(s, i))} title="Klicken zum Kaufen oder ins Grid ziehen">
                    <ItemTile defId={offer.defId} level={offer.level} />
                  </div>
                </Draggable>
                <div className="offer-foot">
                  <span className="price">{priceOf(offer.level)} Gold</span>
                  <button className="tiny" onClick={() => act((s) => toggleFreeze(s, i))} aria-pressed={offer.frozen}>
                    {offer.frozen ? 'Auftauen' : 'Einfrieren'}
                  </button>
                </div>
              </div>
            ) : (
              <div key={i} className="offer sold">verkauft</div>
            ),
          )}
        </div>
        <p className="muted small">Klick auf ein Angebot kauft es auf den ersten freien Platz. Du kannst es auch direkt auf einen Platz ziehen. Zwei gleiche Items gleicher Stufe aufeinander ziehen = nächste Stufe.</p>
      </section>

      <div className="board">
        <section className="panel">
          <h2>Dein Turm</h2>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${COMBAT_RULES.gridColumns}, var(--cell))` }}>
            {gridCells}
          </div>
          <h3>Lager <span className="muted small">(wirkt nicht im Kampf)</span></h3>
          <div className="storage">
            {state.storage.map((item, i) => (
              <DropSlot key={i} id={`storage:${i}`} label={`Lager ${i + 1}`}>
                {item && (
                  <Draggable id={`storage:${i}`} onHover={setHover} item={item}>
                    <ItemTile defId={item.defId} level={item.level} />
                  </Draggable>
                )}
              </DropSlot>
            ))}
          </div>
          <SellZone />
        </section>

        <aside className="panel side">
          <h2>Info</h2>
          {hover ? <ItemInfo defId={hover.defId} level={hover.level} /> : <p className="muted">Fahre mit der Maus über ein Item, um seine Wirkung hier zu sehen.</p>}
          <h3>Perks</h3>
          {state.perks.length === 0 ? (
            <p className="muted small">Noch keine. Nach Runde {RUN_RULES.perkAfterRounds.join(', ')} wählst du einen.</p>
          ) : (
            <ul className="perks">
              {state.perks.map((p, i) => {
                const perk = PERKS.find((x) => x.id === p)!;
                return (
                  <li key={i}>
                    <b>{perk.name}</b>: {perk.description}
                  </li>
                );
              })}
            </ul>
          )}
          <button className="fight" onClick={onFight}>
            Kämpfen!
          </button>
          {gridEmpty && <p className="warn small">Dein Turm ist leer. Ziehe Items ins Grid, sonst verlierst du sicher.</p>}
        </aside>
      </div>

      <DragOverlay>{dragging && <ItemTile defId={dragging.defId} level={dragging.level} />}</DragOverlay>
    </DndContext>
  );
}

function SellZone() {
  const { setNodeRef, isOver } = useDroppable({ id: 'sell' });
  return (
    <div ref={setNodeRef} className={`sell${isOver ? ' over' : ''}`}>
      Hierher ziehen zum Verkaufen (halber Preis: Bronze {sellPriceOf(1)}, Silber {sellPriceOf(2)}, Gold {sellPriceOf(3)}, {levelName(4)} {sellPriceOf(4)} Gold)
    </div>
  );
}

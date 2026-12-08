/**
 * What both duel screens (the online one and the one against the computer) draw over a fighter besides
 * its body: the bodies circling it, and the statuses it carries (burn, poison, ice...).
 */
import Phaser from 'phaser';
import type { Stats, Status } from '@simplegame/shared';
import { OrbitView, StatusIcons } from './mechanicsView';
import { orbitColor } from './status';

type Place = <T extends Phaser.GameObjects.GameObject>(obj: T) => T;

/** How far (world px) a name tag lifts to clear the status icons over a head. */
const TAG_LIFT = 10;

export class FighterFx {
  private orbits = new Map<string, OrbitView>();
  private icons: StatusIcons;

  constructor(private scene: Phaser.Scene, private place: Place, private originX: number) {
    this.icons = new StatusIcons(scene, place);
  }

  /**
   * Draws them for the fighter `id` standing at (x, y) with its feet at `feetY`: its circling bodies when
   * `inFight`, and `marks` over its head. Returns how far its name tag has to lift.
   */
  show(id: string, x: number, y: number, feetY: number, tick: number, stats: Stats, inFight: boolean, marks: readonly Status[], time: number): number {
    let orbit = this.orbits.get(id);
    if (!orbit) this.orbits.set(id, (orbit = new OrbitView(this.scene, this.place, this.originX)));
    orbit.update(tick, { x, y }, inFight ? stats.orbit : 0, orbitColor(stats));
    this.icons.show(id, this.originX + x, feetY - 24, marks, time);
    return marks.length > 0 ? TAG_LIFT : 0;
  }

  forget(id: string): void {
    this.orbits.get(id)?.destroy();
    this.orbits.delete(id);
    this.icons.forget(id);
  }
}

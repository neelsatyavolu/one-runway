// Who may be where on the taxiways. Every block holds one plane at a time. A plane is given the
// next block only if everyone could still finish afterwards, one after another (the "banker's"
// test), so no order of clearances can leave the airport locked up.
import { CONFLICTS } from './network.ts';

export interface Claim {
  id: string;
  /** Blocks held now. */
  held: ReadonlySet<string>;
  /** Blocks still needed to finish, in order. */
  ahead: readonly string[];
}

export class Blocks {
  private owner = new Map<string, string>();

  ownerOf(block: string): string | undefined { return this.owner.get(block); }

  /** The plane in the way of `id` taking this block, if any. */
  blocker(block: string, id: string): string | undefined {
    const o = this.owner.get(block);
    if (o && o !== id) return o;
    for (const c of CONFLICTS.get(block) ?? []) {
      const p = this.owner.get(c);
      if (p && p !== id) return p;
    }
    return undefined;
  }

  take(block: string, id: string): void {
    const o = this.owner.get(block);
    if (o && o !== id) throw new Error(`${id} may not take ${block}: held by ${o}`);
    this.owner.set(block, id);
  }

  release(block: string, id: string): void { if (this.owner.get(block) === id) this.owner.delete(block); }

  releaseAll(id: string): void { for (const [b, o] of this.owner) if (o === id) this.owner.delete(b); }

  get size(): number { return this.owner.size; }

  /** Could everyone finish, in some order, if `id` also held `extra`? */
  safe(claims: readonly Claim[], id?: string, extra: readonly string[] = []): boolean {
    const owner = new Map(this.owner);
    for (const b of extra) owner.set(b, id!);
    // whoever has all the ground they need will be gone in time
    const leave = (who: string) => { for (const [b, o] of owner) if (o === who) owner.delete(b); };
    let left = claims.filter((c) => c.ahead.length > 0);
    for (const c of claims) if (!c.ahead.length) leave(c.id);
    const free = (block: string, who: string) => {
      const o = owner.get(block);
      if (o && o !== who) return false;
      for (const c of CONFLICTS.get(block) ?? []) { const p = owner.get(c); if (p && p !== who) return false; }
      return true;
    };
    while (left.length) {
      const next = left.filter((c) => {
        if (!c.ahead.every((b) => free(b, c.id))) return true;
        leave(c.id);
        return false;
      });
      if (next.length === left.length) return false;
      left = next;
    }
    return true;
  }
}

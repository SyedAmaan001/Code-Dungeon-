/**
 * Player accounts kept in this process, for `npm run play:local`: playing the real game on a
 * computer without PostgreSQL. Everything is lost when the server stops. runtime.ts refuses it in
 * production.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { validateHandle } from "@/domain";
import type { AccountProfile, PlayerAccounts } from "./postgres-player-store";

interface Account extends AccountProfile {
  identity?: { provider: string; subject: string };
}

export class InMemoryPlayerAccounts implements PlayerAccounts {
  private readonly players = new Map<string, Account>();

  private taken(handle: string, except?: string) {
    const wanted = handle.toLowerCase();
    return [...this.players.values()].some(
      (p) => p.playerId !== except && p.handle.toLowerCase() === wanted,
    );
  }

  create: PlayerAccounts["create"] = async ({ handle, visible = true, identity, ageCheck }) => {
    const check = validateHandle(handle);
    if (!check.ok) return { ok: false, reason: check.reason };
    if (identity && !ageCheck)
      return { ok: false, reason: "the age check must be completed first" };
    if (this.taken(check.handle)) return { ok: false, reason: "that name is already taken" };
    const profile = { playerId: randomUUID(), handle: check.handle, visible };
    this.players.set(profile.playerId, { ...profile, identity });
    return { ok: true, profile };
  };

  get: PlayerAccounts["get"] = async (playerId) => {
    const p = this.players.get(playerId);
    return p && { playerId, handle: p.handle, visible: p.visible };
  };

  update: PlayerAccounts["update"] = async (playerId, changes) => {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, reason: "no such player" };
    if (changes.handle !== undefined) {
      const check = validateHandle(changes.handle, p.handle);
      if (!check.ok) return { ok: false, reason: check.reason };
      if (this.taken(check.handle, playerId))
        return { ok: false, reason: "that name is already taken" };
      p.handle = check.handle;
    }
    p.visible = changes.visible ?? p.visible;
    return { ok: true, profile: { playerId, handle: p.handle, visible: p.visible } };
  };

  deleteAccount: PlayerAccounts["deleteAccount"] = async (playerId, beforeCommit) => {
    const p = this.players.get(playerId);
    if (!p) return false;
    await beforeCommit?.(p.identity ?? null);
    return this.players.delete(playerId);
  };

  playerIdForIdentity: PlayerAccounts["playerIdForIdentity"] = async (provider, subject) =>
    [...this.players.values()].find(
      (p) => p.identity?.provider === provider && p.identity.subject === subject,
    )?.playerId;
}

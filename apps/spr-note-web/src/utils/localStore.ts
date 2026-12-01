/**
 * SPR Note — Central LocalStorage Store (Facade)
 * ================================================
 * Centralized localStorage key management and domain stores.
 * Offline-first: Data is retrieved from local cache if API is unavailable.
 * Online sync: Local cache is updated on successful API responses.
 *
 * This TypeScript facade unifies backward-compatible imports from domain stores.
 */

export * from "../stores";

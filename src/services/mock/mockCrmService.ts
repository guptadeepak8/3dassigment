import type { ConfiguratorState } from '../../core/state/types';
import type { CrmService, DesignDraftRecord, PricingQuote } from '../contracts';

const STORAGE_KEY = 'mvp_canopy_saved_drafts_v1';

export class MockCrmService implements CrmService {
  private readonly memoryStore = new Map<string, DesignDraftRecord>();

  private readFromStorage(): DesignDraftRecord[] {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return Array.from(this.memoryStore.values());
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return Array.from(this.memoryStore.values());
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return Array.from(this.memoryStore.values());
      }
      const records = parsed.filter(
        (item): item is DesignDraftRecord =>
          Boolean(item) &&
          typeof item.draftId === 'string' &&
          typeof item.productId === 'string' &&
          Boolean(item.state)
      );
      for (const rec of records) {
        this.memoryStore.set(rec.draftId, rec);
      }
      return records;
    } catch {
      // Sandboxed iframes can throw SecurityError on localStorage access
      return Array.from(this.memoryStore.values());
    }
  }

  private writeToStorage(records: DesignDraftRecord[]): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Handles QuotaExceededError on large artwork payloads or SecurityError in sandboxed iframes
      // In-memory Map retains the saved draft for the current session
    }
  }

  async saveDraft(state: ConfiguratorState, quote: PricingQuote): Promise<DesignDraftRecord> {
    const draftId = `DRF-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const clonedState: ConfiguratorState = JSON.parse(JSON.stringify(state)) as ConfiguratorState;

    const record: DesignDraftRecord = {
      draftId,
      productId: state.productId,
      state: clonedState,
      quoteId: quote.quoteId,
      savedAt: new Date().toISOString(),
    };

    const existing = this.readFromStorage();
    this.memoryStore.set(draftId, record);

    const merged = [record, ...existing.filter((d) => d.draftId !== draftId)].slice(0, 15);
    this.writeToStorage(merged);

    return record;
  }

  async loadDraft(draftId: string): Promise<DesignDraftRecord | null> {
    const fromMemory = this.memoryStore.get(draftId);
    if (fromMemory) {
      return fromMemory;
    }

    const stored = this.readFromStorage();
    return stored.find((d) => d.draftId === draftId) ?? null;
  }

  async listDrafts(): Promise<DesignDraftRecord[]> {
    const records = this.readFromStorage();
    return [...records].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
}

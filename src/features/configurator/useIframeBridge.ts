import { useCallback, useEffect, useRef } from 'react';
import type { ProductSchema } from '../../core/schema/types';
import {
  parseConfiguratorState,
  serializeConfiguratorState,
} from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import type { ShopifyAddToCartPayload } from '../../services/contracts';

export const IFRAME_MESSAGE_SOURCE = 'canopy-configurator';

export interface IframeBridgeConfig {
  isEmbed: boolean;
  allowProductSwitch: boolean;
  emitAddToCart: (payload: ShopifyAddToCartPayload) => void;
}

export function readEmbedFlagsFromUrl(): {
  isEmbed: boolean;
  allowProductSwitch: boolean;
} {
  if (typeof window === 'undefined') {
    return { isEmbed: false, allowProductSwitch: true };
  }
  const params = new URLSearchParams(window.location.search);
  const isEmbed = params.get('embed') === '1';
  const allowSwitchParam = params.get('allowSwitch') === '1';
  return {
    isEmbed,
    allowProductSwitch: !isEmbed || allowSwitchParam,
  };
}

function postToParent(message: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !window.parent) return;
  if (window.parent === window) return;
  try {
    window.parent.postMessage(
      {
        source: IFRAME_MESSAGE_SOURCE,
        ...message,
      },
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage restrictions if parent blocks
  }
}

export function useIframeBridge(options: {
  schema: ProductSchema;
  state: ConfiguratorState;
  contentRef: React.RefObject<HTMLElement | null>;
  onApplyInboundState: (nextState: ConfiguratorState) => void;
}): IframeBridgeConfig {
  const { schema, state, contentRef, onApplyInboundState } = options;
  const flags = readEmbedFlagsFromUrl();

  const schemaRef = useRef(schema);
  const applyRef = useRef(onApplyInboundState);
  schemaRef.current = schema;
  applyRef.current = onApplyInboundState;

  // Emit configurator:ready once on mount
  useEffect(() => {
    postToParent({
      type: 'configurator:ready',
      productId: schemaRef.current.id,
      embed: flags.isEmbed,
    });
  }, [flags.isEmbed]);

  // Emit configurator:change with compact state (no bulky base64 images)
  useEffect(() => {
    const compactJson = serializeConfiguratorState(state, {
      omitImageDataUrls: true,
    });
    postToParent({
      type: 'configurator:change',
      productId: state.productId,
      stateJson: compactJson,
    });
  }, [state]);

  // Observe inner content height and emit configurator:resize when rounded height changes
  useEffect(() => {
    const target = contentRef.current ?? document.body;
    if (!target || typeof ResizeObserver === 'undefined') return;

    let lastRoundedHeight = -1;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      const measured = entry
        ? entry.contentRect.height
        : target.getBoundingClientRect().height;
      const rounded = Math.round(measured);
      if (rounded > 0 && rounded !== lastRoundedHeight) {
        lastRoundedHeight = rounded;
        postToParent({
          type: 'configurator:resize',
          height: rounded,
        });
      }
    });

    observer.observe(target);
    return () => observer.disconnect();
  }, [contentRef]);

  // Listen for inbound configurator:set-state messages and validate via parseConfiguratorState
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      const record = data as Record<string, unknown>;
      if (record.source === IFRAME_MESSAGE_SOURCE) return;
      if (record.type !== 'configurator:set-state') return;

      const rawState =
        typeof record.state === 'string'
          ? record.state
          : typeof record.stateJson === 'string'
            ? record.stateJson
            : record.state && typeof record.state === 'object'
              ? JSON.stringify(record.state)
              : null;

      if (!rawState) return;

      const parsed = parseConfiguratorState(rawState, schemaRef.current);
      if (parsed.ok) {
        applyRef.current(parsed.state);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const emitAddToCart = useCallback((payload: ShopifyAddToCartPayload) => {
    postToParent({
      type: 'configurator:add-to-cart',
      payload,
    });
  }, []);

  return {
    isEmbed: flags.isEmbed,
    allowProductSwitch: flags.allowProductSwitch,
    emitAddToCart,
  };
}

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getProductSchemaById } from '../core/schema/registry';
import {
  createInitialState,
  serializeConfiguratorState,
} from '../core/state/serialization';
import { ConfiguratorApp } from '../features/configurator/ConfiguratorApp';
import { IFRAME_MESSAGE_SOURCE } from '../features/configurator/useIframeBridge';
import { MockCrmService } from '../services/mock/mockCrmService';
import { MockPricingService } from '../services/mock/mockPricingService';

const SAMPLE_SVGS: Record<string, string> = {
  '/samples/acme-outdoor-logo.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240" viewBox="0 0 600 240"><rect width="600" height="240" fill="#FFFFFF"/><text x="262" y="114">ACME</text></svg>',
  '/samples/summit-badge.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><circle cx="200" cy="200" r="184" fill="#0F172A"/><text x="200" y="96">SUMMIT</text></svg>',
  '/samples/trail-stripe.svg':
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="160" viewBox="0 0 800 160"><rect width="800" height="160" fill="#0F172A"/><text x="400" y="78">BASECAMP HQ</text></svg>',
};

function mockSampleFetch(): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const svg = SAMPLE_SVGS[url];
    if (svg) {
      return new Response(svg, {
        status: 200,
        headers: { 'Content-Type': 'image/svg+xml' },
      });
    }
    return new Response('Not Found', { status: 404 });
  });
}

describe('ConfiguratorApp integration flows', () => {
  const originalParent = window.parent;

  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
    mockSampleFetch();
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'parent', {
      value: originalParent,
      configurable: true,
    });
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('customizes sections independently, supports sample logos, and restores cleared sections via Undo', async () => {
    render(
      <ConfiguratorApp
        services={{
          pricingService: new MockPricingService({ delayMs: 0 }),
          crmService: new MockCrmService(),
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$649.00');
    });

    // Switch from Front Roof to Front Valance
    const sectionsRegion = screen.getByRole('region', { name: 'Product sections' });
    const frontValanceBtn = within(sectionsRegion).getByRole('button', { name: /Front Valance/i });
    fireEvent.click(frontValanceBtn);
    expect(frontValanceBtn).toHaveAttribute('aria-pressed', 'true');

    // Apply preset color Crimson Red (#DC2626) to Front Valance
    fireEvent.click(screen.getByRole('button', { name: 'Crimson Red (#DC2626)' }));
    expect(screen.getByText('#DC2626')).toBeInTheDocument();

    // Add a text layer and customize its string
    fireEvent.click(screen.getByRole('button', { name: /Add Text/i }));
    const textInput = screen.getByLabelText('Text Content');
    fireEvent.change(textInput, { target: { value: 'BASECAMP HQ' } });
    expect(screen.getByText('Text (1)')).toBeInTheDocument();

    // Insert a sample logo into Front Valance
    fireEvent.click(screen.getByRole('button', { name: /Acme Outdoor Logo/i }));
    await waitFor(() => {
      expect(screen.getByText('Logos (1)')).toBeInTheDocument();
    });

    // Switch to 2D Edit tab and confirm Konva 2D editor is active for Front Valance
    fireEvent.click(screen.getByRole('tab', { name: '2D Canvas Editor' }));
    expect(screen.getByLabelText('Front Valance 2D artwork editor')).toBeInTheDocument();

    // Switch back to Style tab and verify Front Roof remained independent
    fireEvent.click(screen.getByRole('tab', { name: /1\. Customize Sections/i }));
    const styleSections = screen.getByRole('region', { name: 'Product sections' });
    fireEvent.click(within(styleSections).getByRole('button', { name: /Front Roof/i }));
    expect(screen.getByText('Text (0)')).toBeInTheDocument();
    expect(screen.getByText('Logos (0)')).toBeInTheDocument();

    // Switch back to Front Valance, clear it with red Clear button, and Undo to restore
    fireEvent.click(within(styleSections).getByRole('button', { name: /Front Valance/i }));
    expect(screen.getByText('Text (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear Front Valance' }));

    await waitFor(() => {
      expect(screen.getByText('Text (0)')).toBeInTheDocument();
      expect(screen.getByText('Logos (0)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));

    await waitFor(() => {
      expect(screen.getByText('Text (1)')).toBeInTheDocument();
      expect(screen.getByText('Logos (1)')).toBeInTheDocument();
      expect(screen.getByText('#DC2626')).toBeInTheDocument();
    });
  });

  it('updates dynamic PricingService total when selecting Full Back Wall and Next-Day Rush Production', async () => {
    render(
      <ConfiguratorApp
        services={{
          pricingService: new MockPricingService({ delayMs: 0 }),
          crmService: new MockCrmService(),
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$649.00');
    });

    // Switch to Accessories tab
    fireEvent.click(screen.getByRole('tab', { name: /2\. Options & Accessories/i }));

    // Select Full Back Wall (Single-Sided Print) (+$185 -> $834.00)
    fireEvent.click(
      screen.getByRole('radio', { name: /Full Back Wall \(Single-Sided Print\)/i })
    );
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$834.00');
    });

    // Select Next-Day Rush Production (+$95 -> $929.00)
    fireEvent.click(screen.getByRole('radio', { name: /Next-Day Rush Production/i }));
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$929.00');
      expect(screen.getByText('· 1d')).toBeInTheDocument();
    });

    // Switch back to Style and verify conditional Back Wall appeared
    fireEvent.click(screen.getByRole('tab', { name: /1\. Customize Sections/i }));
    const sectionsRegion = screen.getByRole('region', { name: 'Product sections' });
    expect(within(sectionsRegion).getByRole('button', { name: /Back Wall/i })).toBeInTheDocument();
  });

  it('saves and loads drafts via CrmService and opens centered CartPayloadModal with collapsed Shopify JSON', async () => {
    const crmService = new MockCrmService();

    render(
      <ConfiguratorApp
        services={{
          pricingService: new MockPricingService({ delayMs: 0 }),
          crmService,
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$649.00');
    });

    // Customize Front Roof color -> $664.00 (+$15 fullBleedColorFee)
    fireEvent.click(screen.getByRole('button', { name: 'Royal Blue (#1D4ED8)' }));
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$664.00');
    });

    // Open the floating corner Price Summary drawer to Save & Load drafts
    const pricePill = screen.getByTestId('quote-total-price').closest('button') as HTMLButtonElement;
    fireEvent.click(pricePill);
    const summaryDrawer = screen.getByRole('complementary', { name: 'Price summary drawer' });

    // Save Design via CrmService
    fireEvent.click(within(summaryDrawer).getByRole('button', { name: 'Save Design' }));
    await waitFor(() => {
      expect(within(summaryDrawer).getByRole('button', { name: /Load Saved \(1\)/i })).toBeInTheDocument();
    });

    // Change Front Roof back to Pure White (#FFFFFF) -> $649.00
    fireEvent.click(screen.getByRole('button', { name: 'Pure White (#FFFFFF)' }));
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$649.00');
    });

    // Load Saved -> restores Royal Blue ($664.00)
    fireEvent.click(within(summaryDrawer).getByRole('button', { name: /Load Saved \(1\)/i }));
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$664.00');
    });

    // Close the corner Price Summary drawer
    fireEvent.click(within(summaryDrawer).getByRole('button', { name: 'Close price summary' }));
    expect(screen.queryByRole('complementary', { name: 'Price summary drawer' })).not.toBeInTheDocument();

    // Collapse & expand the Excalidraw-style floating left side panel
    fireEvent.click(screen.getByRole('button', { name: 'Collapse side panel' }));
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand side panel' }));
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();

    // Add current 8x8 Tent to cart -> increments count without popping modal
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }));
    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('1');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Switch to 5x5 Tent and add it to cart -> count increments to 2
    fireEvent.click(screen.getByRole('button', { name: '5×5 Tent' }));
    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$449.00');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }));
    await waitFor(() => {
      expect(screen.getByTestId('cart-count')).toHaveTextContent('2');
    });

    // Open cart modal -> shows both products' descriptions, per-item PDF download, and collapsed Shopify JSON
    fireEvent.click(screen.getByRole('button', { name: 'View cart (2 items)' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ready for Checkout')).toBeInTheDocument();
    expect(within(dialog).getByText('8×8 Custom Canopy Tent')).toBeInTheDocument();
    expect(within(dialog).getByText('5×5 Custom Canopy Tent')).toBeInTheDocument();
    expect(within(dialog).getByText('$664.00 USD')).toBeInTheDocument();
    expect(within(dialog).getByText('$449.00 USD')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('button', { name: 'Download PDF Spec' })).toHaveLength(2);

    const details = dialog.querySelector('details') as HTMLDetailsElement;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('_calculated_total_price');
    expect(details.textContent).toContain('MVP-CANOPY-8X8');
    expect(details.textContent).toContain('MVP-CANOPY-5X5');
  });

  it('switches to 6ft Table Throw schema to prove full configurator reusability', async () => {
    render(
      <ConfiguratorApp
        services={{
          pricingService: new MockPricingService({ delayMs: 0 }),
          crmService: new MockCrmService(),
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$649.00');
    });

    fireEvent.click(screen.getByRole('button', { name: '6ft Table Throw' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Custom Fitted Table Throw' })).toBeInTheDocument();
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$189.00');
    });

    const sectionsRegion = screen.getByRole('region', { name: 'Product sections' });
    expect(within(sectionsRegion).getByRole('button', { name: /Front Drop Panel/i })).toBeInTheDocument();
    expect(within(sectionsRegion).getByRole('button', { name: /Back Drop Panel/i })).toBeInTheDocument();

    // Select 3-Sided Open Back -> Back Drop Panel hides and price updates ($189 - $20 = $169)
    fireEvent.click(screen.getByRole('tab', { name: /2\. Options & Accessories/i }));
    fireEvent.click(screen.getByRole('radio', { name: /3-Sided Open Back/i }));

    await waitFor(() => {
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$169.00');
    });

    fireEvent.click(screen.getByRole('tab', { name: /1\. Customize Sections/i }));
    expect(within(sectionsRegion).queryByRole('button', { name: /Back Drop Panel/i })).not.toBeInTheDocument();
  });

  it('supports ?embed=1 iframe mode postMessage events and inbound configurator:set-state', async () => {
    window.history.replaceState({}, '', '/?embed=1');
    const postMessageSpy = vi.fn();
    Object.defineProperty(window, 'parent', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });

    render(
      <ConfiguratorApp
        services={{
          pricingService: new MockPricingService({ delayMs: 0 }),
          crmService: new MockCrmService(),
        }}
      />
    );

    // Product switcher is hidden in embed mode by default
    expect(screen.queryByRole('group', { name: 'Product switcher' })).not.toBeInTheDocument();

    // Emits configurator:ready and configurator:change on mount
    await waitFor(() => {
      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          source: IFRAME_MESSAGE_SOURCE,
          type: 'configurator:ready',
          productId: 'canopy-tent-8x8',
          embed: true,
        }),
        '*'
      );
      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          source: IFRAME_MESSAGE_SOURCE,
          type: 'configurator:change',
          productId: 'canopy-tent-8x8',
        }),
        '*'
      );
    });

    // Dispatch valid inbound configurator:set-state from host parent
    const schema = getProductSchemaById('canopy-tent-8x8');
    const inboundState = createInitialState(schema);
    inboundState.quantity = 2;
    inboundState.selectedVariants.turnaround = 'rush';

    fireEvent(
      window,
      new MessageEvent('message', {
        data: {
          type: 'configurator:set-state',
          state: serializeConfiguratorState(inboundState),
        },
      })
    );

    await waitFor(() => {
      // ($649 + $95) * 2 * (1 - 0.08) = 1488 * 0.92 = $1368.96
      expect(screen.getByTestId('quote-total-price')).toHaveTextContent('$1368.96');
    });

    // Trigger Add to Cart -> emits configurator:add-to-cart to parent
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }));
    await waitFor(() => {
      expect(postMessageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          source: IFRAME_MESSAGE_SOURCE,
          type: 'configurator:add-to-cart',
          payload: expect.objectContaining({
            items: expect.arrayContaining([
              expect.objectContaining({
                quantity: 2,
              }),
            ]),
          }),
        }),
        '*'
      );
    });
  });
});

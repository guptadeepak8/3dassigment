import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { CommerceCartAdapter, CrmService, PricingService } from './contracts';
import { MockCrmService } from './mock/mockCrmService';
import { MockPricingService } from './mock/mockPricingService';
import { ShopifyCartAdapter } from './shopify/shopifyCartAdapter';

export interface ServiceBundle {
  pricingService: PricingService;
  crmService: CrmService;
  cartAdapter: CommerceCartAdapter;
}

const ServiceContext = createContext<ServiceBundle | null>(null);

export interface ServiceProviderProps {
  children: ReactNode;
  services?: Partial<ServiceBundle>;
}

export function ServiceProvider({ children, services }: ServiceProviderProps) {
  const bundle = useMemo<ServiceBundle>(() => {
    return {
      pricingService: services?.pricingService ?? new MockPricingService(),
      crmService: services?.crmService ?? new MockCrmService(),
      cartAdapter: services?.cartAdapter ?? new ShopifyCartAdapter(),
    };
  }, [services?.pricingService, services?.crmService, services?.cartAdapter]);

  return <ServiceContext.Provider value={bundle}>{children}</ServiceContext.Provider>;
}

export function useServices(): ServiceBundle {
  const ctx = useContext(ServiceContext);
  if (!ctx) {
    throw new Error('useServices must be used inside a ServiceProvider.');
  }
  return ctx;
}
